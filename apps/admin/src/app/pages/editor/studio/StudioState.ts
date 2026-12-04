/**
 * ============================================================================
 * STUDIO STATE MACHINE & REDUCER
 * ============================================================================
 * 
 * PURPOSE:
 * Contains the single source of truth for the Visual Builder.
 * Operates like a Redux store / React reducer managing:
 *   1. `tree`: The active hierarchical JSON tree of builder nodes (rootIds + nodes).
 *   2. `selectedId`: The currently highlighted/inspected element on the canvas.
 *   3. `history`: Past & future snapshots for full Undo / Redo capabilities.
 *   4. `breakpoint`: Current preview mode ('desktop' | 'tablet' | 'mobile').
 *   5. `draggedType` / `dropTargetId`: Drag-and-drop state between palette and canvas.
 * 
 * KEY ACTIONS:
 * - ADD_NODE: Instantiates a new component node and attaches it to parent.
 * - DELETE_NODE: Recursively removes a node and cleans up parent children arrays.
 * - MOVE_NODE: Reorders or nests nodes within the tree hierarchy.
 * - UPDATE_NODE_CONTENT: Updates text, links, or element props.
 * - UPDATE_NODE_STYLES: Updates visual CSS attributes and responsive overrides.
 * - UNDO / REDO: Traverses the past/future snapshot stacks.
 * ============================================================================
 */

import {
  BuilderNode,
  PageBlockTree,
  ElementType,
  cloneNodeTree,
  canAcceptChild,
  ElementStyles,
  type ContentBinding,
  type DynamicQueryConfig,
  type StudioDynamicModules,
  selectDynamicPreviewRecords,
} from '@envint/shared';

export { selectDynamicPreviewRecords };

export type Breakpoint = 'desktop' | 'tablet' | 'mobile';

export interface StudioState {
  tree: PageBlockTree;
  selectedId: string | null;
  hoveredId: string | null;
  draggedType: ElementType | null;
  draggedExistingId: string | null;
  dropTargetId: string | null;
  dropPosition: 'before' | 'after' | 'inside' | null;
  breakpoint: Breakpoint;
  activeLeftTab: 'palette' | 'navigator' | 'templates';
  history: {
    past: PageBlockTree[];
    future: PageBlockTree[];
  };
  isDirty: boolean;
  saveStatus: 'saved' | 'saving' | 'unsaved' | 'published';
  /** Real team members from the CMS database — powers team-grid parity on the canvas. */
  teamMembers?: Array<{ name: string; role?: string | null; imageUrl?: string | null }>;
  /** Server-resolved records keyed by dynamic builder node id. */
  dynamicModules: StudioDynamicModules;
}

export type StudioAction =
  | { type: 'SET_TREE'; tree: PageBlockTree }
  | { type: 'SELECT_NODE'; id: string | null }
  | { type: 'HOVER_NODE'; id: string | null }
  | { type: 'SET_BREAKPOINT'; breakpoint: Breakpoint }
  | { type: 'SET_LEFT_TAB'; tab: 'palette' | 'navigator' | 'templates' }
  | { type: 'SET_DRAGGED_PALETTE_ITEM'; elementType: ElementType | null }
  | { type: 'SET_DRAGGED_EXISTING_NODE'; nodeId: string | null }
  | { type: 'SET_DROP_TARGET'; targetId: string | null; position: 'before' | 'after' | 'inside' | null }
  | { type: 'ADD_NODE'; node: BuilderNode; targetParentId?: string | null; targetIndex?: number; insertPosition?: 'before' | 'after' | 'inside'; relativeNodeId?: string }
  | { type: 'MOVE_NODE'; nodeId: string; targetParentId: string | null; targetIndex: number }
  | { type: 'DUPLICATE_NODE'; nodeId: string }
  | { type: 'DELETE_NODE'; nodeId: string }
  | { type: 'UPDATE_CONTENT'; nodeId: string; content: Partial<any> }
  | { type: 'UPDATE_BINDING'; nodeId: string; field: string; binding: ContentBinding | null }
  | { type: 'UPDATE_DYNAMIC_QUERY'; nodeId: string; query: DynamicQueryConfig }
  | { type: 'UPDATE_STYLES'; nodeId: string; styles: Partial<ElementStyles>; breakpoint?: Breakpoint }
  | { type: 'UPDATE_VISIBILITY'; nodeId: string; visibility: { desktop?: boolean; tablet?: boolean; mobile?: boolean } }
  | { type: 'RENAME_NODE'; nodeId: string; name: string }
  | { type: 'SET_SAVE_STATUS'; status: 'saved' | 'saving' | 'unsaved' | 'published' }
  | { type: 'SET_SAVE_SUCCESS' }
  | { type: 'UNDO' }
  | { type: 'REDO' };

let lastHistoryTime = 0;
let lastHistoryKey: string | null = null;
function pushHistory(
  state: StudioState,
  debounceMs = 0,
  debounceKey: string | null = null
): { past: PageBlockTree[]; future: PageBlockTree[] } {
  const now = Date.now();
  if (
    debounceMs > 0 &&
    debounceKey !== null &&
    debounceKey === lastHistoryKey &&
    now - lastHistoryTime < debounceMs &&
    state.history.past.length > 0
  ) {
    return state.history;
  }
  lastHistoryTime = now;
  lastHistoryKey = debounceKey;
  const clonedTree = typeof structuredClone === 'function' ? structuredClone(state.tree) : JSON.parse(JSON.stringify(state.tree));
  const newPast = [...state.history.past, clonedTree];
  if (newPast.length > 50) newPast.shift();
  return {
    past: newPast,
    future: [],
  };
}

export function createInitialStudioState(
  tree: PageBlockTree,
  teamMembers?: StudioState['teamMembers'],
  dynamicModules: StudioDynamicModules = {},
): StudioState {
  return {
    tree,
    selectedId: null,
    hoveredId: null,
    draggedType: null,
    draggedExistingId: null,
    dropTargetId: null,
    dropPosition: null,
    breakpoint: 'desktop',
    activeLeftTab: 'palette',
    history: { past: [], future: [] },
    isDirty: false,
    saveStatus: 'saved',
    teamMembers,
    dynamicModules,
  };
}

export function studioReducer(state: StudioState, action: StudioAction): StudioState {
  switch (action.type) {
    case 'SET_TREE':
      lastHistoryTime = 0;
      lastHistoryKey = null;
      return {
        ...state,
        tree: action.tree,
        selectedId: action.tree.rootIds[0] || null,
        isDirty: false,
        saveStatus: 'saved',
        history: { past: [], future: [] },
      };

    case 'SELECT_NODE':
      return { ...state, selectedId: action.id };

    case 'HOVER_NODE':
      return { ...state, hoveredId: action.id };

    case 'SET_BREAKPOINT':
      return { ...state, breakpoint: action.breakpoint };

    case 'SET_LEFT_TAB':
      return { ...state, activeLeftTab: action.tab };

    case 'SET_DRAGGED_PALETTE_ITEM':
      return { ...state, draggedType: action.elementType };

    case 'SET_DRAGGED_EXISTING_NODE':
      return { ...state, draggedExistingId: action.nodeId };

    case 'SET_DROP_TARGET': {
      // Skip redundant updates so dragging across the canvas doesn't re-render
      // the entire tree on every pixel of pointer movement.
      if (state.dropTargetId === action.targetId && state.dropPosition === action.position) return state;
      return { ...state, dropTargetId: action.targetId, dropPosition: action.position };
    }

    case 'ADD_NODE': {
      const history = pushHistory(state);
      const newTree: PageBlockTree =
        typeof structuredClone === 'function'
          ? structuredClone(state.tree)
          : JSON.parse(JSON.stringify(state.tree));
      const newNode = action.node;

      // Determine parent and insertion index (always enforcing valid container nesting)
      if (newNode.type === 'section') {
        // Section is always added at root — if a nested node is selected, insert after its root section
        newNode.parentId = null;
        let rootAnchorId: string | null = action.relativeNodeId ?? action.targetParentId ?? null;
        let guard = 0;
        while (rootAnchorId && !newTree.rootIds.includes(rootAnchorId) && guard++ < 50) {
          rootAnchorId = newTree.nodes[rootAnchorId]?.parentId ?? null;
        }
        if (rootAnchorId && newTree.rootIds.includes(rootAnchorId)) {
          const idx = newTree.rootIds.indexOf(rootAnchorId);
          const insertIdx = action.insertPosition === 'before' ? idx : idx + 1;
          newTree.rootIds.splice(insertIdx, 0, newNode.id);
        } else {
          newTree.rootIds.push(newNode.id);
        }
      } else {
        let resolvedParentId: string | null = null;
        let anchorChildId: string | null = null;
        const pos = action.insertPosition ?? 'after';

        const explicitParent = action.targetParentId ? newTree.nodes[action.targetParentId] : undefined;
        const relNode = action.relativeNodeId ? newTree.nodes[action.relativeNodeId] : undefined;

        if (explicitParent && canAcceptChild(explicitParent.type, newNode.type)) {
          resolvedParentId = explicitParent.id;
          // Only anchor relative to a sibling if relativeNodeId is actually a child of explicitParent
          if (relNode && relNode.id !== explicitParent.id && explicitParent.children.includes(relNode.id)) {
            anchorChildId = relNode.id;
          }
        } else {
          // Target was omitted, a leaf node (e.g. paragraph/heading/image), or a container that cannot hold newNode.type
          const startNode = explicitParent ?? relNode;
          if (startNode) {
            // If a section/container itself is selected and has a child container that can accept newNode.type, insert inside it
            const directChildContainer =
              startNode.type === 'section' && pos !== 'before'
                ? startNode.children
                    .map((cid) => newTree.nodes[cid])
                    .find((c) => c && canAcceptChild(c.type, newNode.type))
                : undefined;

            if (directChildContainer) {
              resolvedParentId = directChildContainer.id;
            } else {
              // Walk up ancestors until we find a container that accepts newNode.type, inserting after the branch we came from
              let curr: BuilderNode | undefined = startNode;
              let guard = 0;
              while (curr && guard++ < 50) {
                const parent: BuilderNode | undefined = curr.parentId ? newTree.nodes[curr.parentId] : undefined;
                if (parent && canAcceptChild(parent.type, newNode.type)) {
                  resolvedParentId = parent.id;
                  anchorChildId = curr.id;
                  break;
                }
                curr = parent;
              }
            }
          }
        }

        // Fallback: find the first compatible container inside the first section (or any root section)
        if (!resolvedParentId) {
          for (const rootId of newTree.rootIds) {
            const rootNode = newTree.nodes[rootId];
            if (!rootNode) continue;
            const childMatch = rootNode.children
              .map((cid) => newTree.nodes[cid])
              .find((c) => c && canAcceptChild(c.type, newNode.type));
            if (childMatch) {
              resolvedParentId = childMatch.id;
              break;
            }
            if (canAcceptChild(rootNode.type, newNode.type)) {
              resolvedParentId = rootNode.id;
              break;
            }
          }
          // Last-resort fallback: attach to the first root section if one exists (SectionPrimitive renders children)
          if (!resolvedParentId && newTree.rootIds[0] && newTree.nodes[newTree.rootIds[0]]) {
            resolvedParentId = newTree.rootIds[0];
          }
        }

        if (resolvedParentId && newTree.nodes[resolvedParentId]) {
          newNode.parentId = resolvedParentId;
          const parent = newTree.nodes[resolvedParentId];
          if (anchorChildId && pos !== 'inside') {
            const idx = parent.children.indexOf(anchorChildId);
            if (idx !== -1) {
              const insertIdx = pos === 'before' ? idx : idx + 1;
              parent.children.splice(insertIdx, 0, newNode.id);
            } else {
              parent.children.push(newNode.id);
            }
          } else {
            parent.children.push(newNode.id);
          }
        } else {
          // Empty page with no sections yet: append at root so the node is never orphaned
          newNode.parentId = null;
          newTree.rootIds.push(newNode.id);
        }
      }

      newTree.nodes[newNode.id] = newNode;

      return {
        ...state,
        tree: newTree,
        selectedId: newNode.id,
        isDirty: true,
        saveStatus: 'unsaved',
        history,
      };
    }

    case 'MOVE_NODE': {
      const { nodeId, targetParentId, targetIndex } = action;
      const node = state.tree.nodes[nodeId];
      if (!node) return state;

      // Cycle prevention: Cannot move node into itself
      if (nodeId === targetParentId) return state;

      // Cycle prevention: Cannot move node into any of its own descendants
      if (targetParentId !== null) {
        let ancestorId: string | null = targetParentId;
        const visitedAncestors = new Set<string>();
        while (ancestorId) {
          if (ancestorId === nodeId) return state; // Target parent is inside nodeId!
          if (visitedAncestors.has(ancestorId)) break;
          visitedAncestors.add(ancestorId);
          ancestorId = state.tree.nodes[ancestorId]?.parentId ?? null;
        }
      }

      const history = pushHistory(state);
      const newTree: PageBlockTree = JSON.parse(JSON.stringify(state.tree));

      // 1. Remove from old location
      if (node.parentId === null) {
        newTree.rootIds = newTree.rootIds.filter((id) => id !== nodeId);
      } else if (newTree.nodes[node.parentId]) {
        newTree.nodes[node.parentId].children = newTree.nodes[node.parentId].children.filter(
          (id) => id !== nodeId
        );
      }

      // 2. Insert into new location
      if (targetParentId === null) {
        newTree.nodes[nodeId].parentId = null;
        newTree.rootIds.splice(targetIndex, 0, nodeId);
      } else if (newTree.nodes[targetParentId]) {
        newTree.nodes[nodeId].parentId = targetParentId;
        newTree.nodes[targetParentId].children.splice(targetIndex, 0, nodeId);
      }

      return {
        ...state,
        tree: newTree,
        selectedId: nodeId,
        isDirty: true,
        saveStatus: 'unsaved',
        history,
      };
    }

    case 'DUPLICATE_NODE': {
      const originalNode = state.tree.nodes[action.nodeId];
      if (!originalNode) return state;

      const history = pushHistory(state);
      const newTree: PageBlockTree = JSON.parse(JSON.stringify(state.tree));
      const { newRootId, clonedNodes } = cloneNodeTree(action.nodeId, newTree.nodes, originalNode.parentId);

      // Merge cloned nodes into dictionary
      Object.assign(newTree.nodes, clonedNodes);

      // Insert cloned node next to original
      if (originalNode.parentId === null) {
        const idx = newTree.rootIds.indexOf(action.nodeId);
        newTree.rootIds.splice(idx + 1, 0, newRootId);
      } else if (newTree.nodes[originalNode.parentId]) {
        const parent = newTree.nodes[originalNode.parentId];
        const idx = parent.children.indexOf(action.nodeId);
        parent.children.splice(idx + 1, 0, newRootId);
      }

      return {
        ...state,
        tree: newTree,
        selectedId: newRootId,
        isDirty: true,
        saveStatus: 'unsaved',
        history,
      };
    }

    case 'DELETE_NODE': {
      const node = state.tree.nodes[action.nodeId];
      if (!node) return state;

      const history = pushHistory(state);
      const newTree: PageBlockTree = JSON.parse(JSON.stringify(state.tree));

      // Recursively collect all descendant node IDs
      const toDelete = new Set<string>();
      function collectDescendants(id: string) {
        toDelete.add(id);
        const curr = newTree.nodes[id];
        if (curr) {
          for (const childId of curr.children) collectDescendants(childId);
        }
      }
      collectDescendants(action.nodeId);

      // Remove from parent's children array or rootIds
      if (node.parentId === null) {
        newTree.rootIds = newTree.rootIds.filter((id) => id !== action.nodeId);
      } else if (newTree.nodes[node.parentId]) {
        newTree.nodes[node.parentId].children = newTree.nodes[node.parentId].children.filter(
          (id) => id !== action.nodeId
        );
      }

      // Delete all collected IDs from lookup table
      toDelete.forEach((id) => {
        delete newTree.nodes[id];
      });

      return {
        ...state,
        tree: newTree,
        selectedId: state.selectedId && toDelete.has(state.selectedId) ? null : state.selectedId,
        isDirty: true,
        saveStatus: 'unsaved',
        history,
      };
    }

    case 'UPDATE_CONTENT': {
      const node = state.tree.nodes[action.nodeId];
      if (!node) return state;

      // Skip no-op updates so focus/blur without actual edits never marks the page dirty or pollutes Undo history
      const existingContent = node.content || {};
      const entries = Object.entries(action.content || {});
      if (entries.length === 0 || entries.every(([k, v]) => existingContent[k] === v)) {
        return state;
      }

      const history = pushHistory(state, 600, `UPDATE_CONTENT:${action.nodeId}`);
      const newTree: PageBlockTree = {
        ...state.tree,
        nodes: {
          ...state.tree.nodes,
          [action.nodeId]: {
            ...node,
            content: {
              ...existingContent,
              ...action.content,
            },
          },
        },
      };

      return {
        ...state,
        tree: newTree,
        isDirty: true,
        saveStatus: 'unsaved',
        history,
      };
    }

    case 'UPDATE_BINDING': {
      const node = state.tree.nodes[action.nodeId];
      if (!node) return state;

      const history = pushHistory(state);
      const bindings = { ...(node.content.bindings ?? {}) };
      if (action.binding) bindings[action.field] = action.binding;
      else delete bindings[action.field];

      const nextContent = {
        ...node.content,
        ...(Object.keys(bindings).length > 0 ? { bindings } : {}),
      };
      if (Object.keys(bindings).length === 0) delete nextContent.bindings;

      const newTree: PageBlockTree = {
        ...state.tree,
        nodes: {
          ...state.tree.nodes,
          [action.nodeId]: {
            ...node,
            content: nextContent,
          },
        },
      };

      return { ...state, tree: newTree, isDirty: true, saveStatus: 'unsaved', history };
    }

    case 'UPDATE_DYNAMIC_QUERY': {
      const node = state.tree.nodes[action.nodeId];
      if (!node) return state;
      const history = pushHistory(state);
      const newTree: PageBlockTree = {
        ...state.tree,
        nodes: {
          ...state.tree.nodes,
          [action.nodeId]: {
            ...node,
            content: {
              ...node.content,
              query: action.query,
            },
          },
        },
      };
      return { ...state, tree: newTree, isDirty: true, saveStatus: 'unsaved', history };
    }

    case 'UPDATE_STYLES': {
      const node = state.tree.nodes[action.nodeId];
      if (!node) return state;

      const bp = action.breakpoint || state.breakpoint;
      const history = pushHistory(state, 600, `UPDATE_STYLES:${action.nodeId}:${bp}`);
      const updatedNode = { ...node };

      if (bp === 'desktop') {
        const nextStyles: Record<string, any> = { ...(node.styles || {}) };
        for (const [key, val] of Object.entries(action.styles)) {
          if (val === undefined) delete nextStyles[key];
          else nextStyles[key] = val;
        }
        updatedNode.styles = nextStyles;
      } else {
        const resp = { ...(node.responsiveStyles || {}) } as Record<string, any>;
        const nextBpStyles: Record<string, any> = { ...(resp[bp] || {}) };
        for (const [key, val] of Object.entries(action.styles)) {
          if (val === undefined) delete nextBpStyles[key];
          else nextBpStyles[key] = val;
        }
        if (Object.keys(nextBpStyles).length === 0) {
          delete resp[bp];
        } else {
          resp[bp] = nextBpStyles;
        }
        updatedNode.responsiveStyles = resp;
      }

      const newTree: PageBlockTree = {
        ...state.tree,
        nodes: {
          ...state.tree.nodes,
          [action.nodeId]: updatedNode,
        },
      };

      return {
        ...state,
        tree: newTree,
        isDirty: true,
        saveStatus: 'unsaved',
        history,
      };
    }

    case 'UPDATE_VISIBILITY': {
      const node = state.tree.nodes[action.nodeId];
      if (!node) return state;

      const history = pushHistory(state);
      const currentVis = node.visibility || { desktop: true, tablet: true, mobile: true };
      const newTree: PageBlockTree = {
        ...state.tree,
        nodes: {
          ...state.tree.nodes,
          [action.nodeId]: {
            ...node,
            visibility: {
              desktop: action.visibility?.desktop ?? currentVis.desktop ?? true,
              tablet: action.visibility?.tablet ?? currentVis.tablet ?? true,
              mobile: action.visibility?.mobile ?? currentVis.mobile ?? true,
            },
          },
        },
      };

      return {
        ...state,
        tree: newTree,
        isDirty: true,
        saveStatus: 'unsaved',
        history,
      };
    }

    case 'RENAME_NODE': {
      const node = state.tree.nodes[action.nodeId];
      if (!node) return state;

      const history = pushHistory(state);
      const newTree: PageBlockTree = {
        ...state.tree,
        nodes: {
          ...state.tree.nodes,
          [action.nodeId]: {
            ...node,
            name: action.name,
          },
        },
      };

      return {
        ...state,
        tree: newTree,
        isDirty: true,
        saveStatus: 'unsaved',
        history,
      };
    }

    case 'SET_SAVE_STATUS':
      return {
        ...state,
        saveStatus: action.status,
        isDirty:
          action.status === 'unsaved'
            ? true
            : action.status === 'saved' || action.status === 'published'
              ? false
              : state.isDirty,
      };

    case 'SET_SAVE_SUCCESS':
      return { ...state, saveStatus: 'saved', isDirty: false };

    case 'UNDO': {
      if (state.history.past.length === 0) return state;
      lastHistoryTime = 0;
      lastHistoryKey = null;
      const prev = state.history.past[state.history.past.length - 1];
      const newPast = state.history.past.slice(0, -1);
      return {
        ...state,
        tree: prev,
        isDirty: true,
        saveStatus: 'unsaved',
        history: {
          past: newPast,
          future: [JSON.parse(JSON.stringify(state.tree)), ...state.history.future],
        },
      };
    }

    case 'REDO': {
      if (state.history.future.length === 0) return state;
      lastHistoryTime = 0;
      lastHistoryKey = null;
      const next = state.history.future[0];
      const newFuture = state.history.future.slice(1);
      return {
        ...state,
        tree: next,
        isDirty: true,
        saveStatus: 'unsaved',
        history: {
          past: [...state.history.past, JSON.parse(JSON.stringify(state.tree))],
          future: newFuture,
        },
      };
    }

    default:
      return state;
  }
}
