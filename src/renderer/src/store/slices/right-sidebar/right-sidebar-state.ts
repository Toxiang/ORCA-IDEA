import type { EditorGet, EditorSet } from '../editor/types/editor-set-get'
import type {
  ActiveRightSidebarTab,
  ActivityBarPosition,
  RightSidebarExplorerView
} from '../../../../../shared/ui-chrome/ui-chrome-types'
import { isPluginPanelTabKey } from '../../../../../shared/plugins/frames/plugin-tab-key'
import { defaultFileSearchState } from '../editor/search/file-search-state'
import { rememberJavaToolRoute } from './right-sidebar-route'
import { openSourceControlDestination } from './right-sidebar-source-control-route'
import {
  createRightSidebarContextualState,
  isBottomToolTab,
  isProjectToolTab,
  type RightSidebarContextualState
} from './right-sidebar-contextual-state'

// Why: never reset or reused, so a scan admitted before any seed can always tell it is stale,
// even after the seed is consumed or the workspace's search state is purged and recreated.
let lastFileSearchRevision = 0

type ExplorerSearchPayload = { query?: string | null; includePattern?: string | null }
type ExplorerSearchState = ReturnType<typeof defaultFileSearchState>

function nextExplorerSearchState(
  current: ExplorerSearchState,
  payload?: ExplorerSearchPayload
): ExplorerSearchState {
  const query = payload?.query?.trim() ? payload.query : null
  const includePattern = payload?.includePattern?.trim() ? payload.includePattern : null
  const shouldSeed = Boolean(query || includePattern)
  const shouldFocus = !shouldSeed
  return {
    ...current,
    ...(query ? { query } : {}),
    ...(includePattern ? { includePattern } : {}),
    ...(shouldSeed
      ? {
          results: null,
          resultOwner: null,
          error: null,
          loading: false,
          searchRevision: ++lastFileSearchRevision,
          collapsedFiles: new Set<string>(),
          seedRequestId: (current.seedRequestId ?? 0) + 1,
          seedKind:
            query || (current.seedRequestId !== undefined && current.seedKind === 'query')
              ? ('query' as const)
              : ('filters' as const),
          ...(query ? { active: true } : {})
        }
      : {}),
    ...(shouldFocus ? { focusRequestId: (current.focusRequestId ?? 0) + 1 } : {})
  }
}

export type RightSidebarState = RightSidebarContextualState & {
  rightSidebarOpen: boolean
  /** In memory, set only on a bot page: the workspace choice its panel stands in for, which is what persists. */
  rightSidebarOpenBeforeBots: boolean | null
  rightSidebarWidth: number
  rightSidebarTab: ActiveRightSidebarTab
  /** In memory, set only on a bot page: the workspace tab its panel stands in for, which is what persists. */
  rightSidebarTabBeforeBots: ActiveRightSidebarTab | null
  rightSidebarExplorerView: RightSidebarExplorerView
  rightSidebarRouteRequestId: number
  /** Whether the latest route asked Agents to focus its search box (keyboard activation of its tab). */
  rightSidebarRouteFocusesVaultSearch: boolean
  /** Set to ask the Agent Session Search panel to widen to all computers and focus its box. */
  aiVaultSearchFocusRequested: boolean
  rightSidebarTabByWorktree: Record<string, ActiveRightSidebarTab>
  rightSidebarExplorerViewByWorktree: Record<string, RightSidebarExplorerView>
  /** In memory: the tab the mounted sidebar renders, which differs from rightSidebarTab when that tab is hidden here. */
  rightSidebarEffectiveTab: ActiveRightSidebarTab | null
  activityBarOrder: string[]
  /** Bot pages keep their own order, so their tabs never move workspace tabs. */
  activityBarBotOrder: string[]
  activityBarHidden: string[]
  setActivityBarOrder: (order: string[]) => void
  setActivityBarBotOrder: (order: string[]) => void
  setActivityBarHidden: (hidden: string[]) => void
  activityBarPosition: ActivityBarPosition
  toggleRightSidebar: () => void
  setRightSidebarOpen: (open: boolean) => void
  showSourceControl: () => void
  setRightSidebarWidth: (width: number) => void
  setRightSidebarTab: (tab: ActiveRightSidebarTab, options?: { focusVaultSearch?: boolean }) => void
  showRightSidebarFiles: () => void
  showRightSidebarSearch: (payload?: {
    query?: string | null
    includePattern?: string | null
  }) => void
  showLeftProjectFiles: () => void
  showLeftProjectSearch: (payload?: {
    query?: string | null
    includePattern?: string | null
  }) => void
  showAiVaultSearch: () => void
  clearAiVaultSearchFocusRequest: () => void
  setRightSidebarEffectiveTab: (tab: ActiveRightSidebarTab | null) => void
  setActivityBarPosition: (position: ActivityBarPosition) => void
}

export function createRightSidebarState(set: EditorSet, get: EditorGet): RightSidebarState {
  return {
    ...createRightSidebarContextualState(set, get),
    rightSidebarOpen: false,
    rightSidebarOpenBeforeBots: null,
    rightSidebarWidth: 280,
    rightSidebarTab: 'explorer',
    rightSidebarTabBeforeBots: null,
    rightSidebarExplorerView: 'files',
    rightSidebarRouteRequestId: 0,
    rightSidebarRouteFocusesVaultSearch: false,
    aiVaultSearchFocusRequested: false,
    rightSidebarTabByWorktree: {},
    rightSidebarExplorerViewByWorktree: {},
    rightSidebarEffectiveTab: null,
    activityBarPosition: 'top',
    activityBarOrder: [],
    activityBarBotOrder: [],
    activityBarHidden: [],
    setActivityBarOrder: (activityBarOrder) => set({ activityBarOrder }),
    setActivityBarBotOrder: (activityBarBotOrder) => set({ activityBarBotOrder }),
    setActivityBarHidden: (activityBarHidden) => set({ activityBarHidden }),
    toggleRightSidebar: () => {
      const state = get()
      if (isProjectToolTab(state.projectToolTab)) {
        state.toggleProjectTool(state.projectToolTab)
        return
      }
      if (state.rightSidebarOpen) {
        set({ rightSidebarOpen: false, projectToolOpen: false })
        return
      }
      const tab = state.rightSidebarTab
      if (isProjectToolTab(tab)) {
        state.openProjectTool(tab)
        return
      }
      if (isPluginPanelTabKey(tab)) {
        state.openPluginPanel(tab)
        return
      }
      if (tab.startsWith('bot-')) {
        set({ rightSidebarOpen: true })
      }
    },
    setRightSidebarOpen: (open) => {
      if (!open) {
        set({ rightSidebarOpen: false })
        return
      }
      const state = get()
      const tab = state.rightSidebarTab
      if (tab === 'explorer') {
        get().showLeftProjectFiles()
        return
      }
      if (tab === 'source-control') {
        openSourceControlDestination(set, get)
        return
      }
      if (isProjectToolTab(tab)) {
        state.openProjectTool(tab)
        return
      }
      if (isPluginPanelTabKey(tab)) {
        state.openPluginPanel(tab)
        return
      }
      if (isBottomToolTab(tab)) {
        set({ rightSidebarOpen: false })
        state.openBottomTool(tab, {
          focusVaultSearch: tab === 'vault' && state.rightSidebarRouteFocusesVaultSearch
        })
        return
      }
      set({ rightSidebarOpen: true })
    },
    showSourceControl: () => openSourceControlDestination(set, get),
    setRightSidebarWidth: (width) => set({ rightSidebarWidth: width }),
    setRightSidebarTab: (tab, options) =>
      set((s) => ({
        rightSidebarTab: tab,
        ...rememberJavaToolRoute(s, tab),
        ...(isProjectToolTab(tab)
          ? {
              projectToolTab: tab,
              projectToolWorktreeId: s.activeWorktreeId
            }
          : {}),
        rightSidebarRouteRequestId: s.rightSidebarRouteRequestId + 1,
        rightSidebarRouteFocusesVaultSearch: tab === 'vault' && options?.focusVaultSearch === true,
        ...(tab === 'explorer' ? { rightSidebarExplorerView: 'files' as const } : {})
      })),
    showRightSidebarFiles: () => {
      get().showLeftProjectFiles()
    },
    showRightSidebarSearch: (payload) => {
      get().showLeftProjectSearch(payload)
    },
    showLeftProjectFiles: () => {
      set((s) => {
        const id = s.activeWorktreeId
        const search = id ? s.fileSearchStateByWorktree[id] : undefined
        const revision = ++lastFileSearchRevision
        return {
          leftSidebarView: 'project' as const,
          sidebarOpen: true,
          ...(s.rightSidebarOpen &&
          (s.rightSidebarTab === 'explorer' || s.rightSidebarEffectiveTab === 'explorer')
            ? { rightSidebarOpen: false }
            : {}),
          rightSidebarExplorerView: 'files' as const,
          rightSidebarRouteRequestId: s.rightSidebarRouteRequestId + 1,
          ...(id && {
            rightSidebarExplorerViewByWorktree: {
              ...s.rightSidebarExplorerViewByWorktree,
              [id]: 'files' as const
            }
          }),
          ...(id &&
            search && {
              fileSearchStateByWorktree: {
                ...s.fileSearchStateByWorktree,
                [id]: {
                  ...search,
                  active: false,
                  query: '',
                  results: null,
                  resultOwner: null,
                  error: null,
                  loading: false,
                  collapsedFiles: new Set<string>(),
                  seedRequestId: undefined,
                  seedKind: undefined,
                  focusRequestId: undefined,
                  searchRevision: revision,
                  clearDraftRequestId: revision
                }
              }
            })
        }
      })
    },
    showLeftProjectSearch: (payload) => {
      set((s) => {
        const next = {
          leftSidebarView: 'project' as const,
          sidebarOpen: true,
          ...(s.rightSidebarOpen &&
          (s.rightSidebarTab === 'explorer' || s.rightSidebarEffectiveTab === 'explorer')
            ? { rightSidebarOpen: false }
            : {}),
          rightSidebarExplorerView: 'files' as const,
          rightSidebarRouteRequestId: s.rightSidebarRouteRequestId + 1,
          ...(s.activeWorktreeId
            ? {
                rightSidebarExplorerViewByWorktree: {
                  ...s.rightSidebarExplorerViewByWorktree,
                  [s.activeWorktreeId]: 'files' as const
                }
              }
            : {})
        }
        if (!s.activeWorktreeId) {
          return next
        }
        const current = s.fileSearchStateByWorktree[s.activeWorktreeId] || defaultFileSearchState()
        return {
          ...next,
          fileSearchStateByWorktree: {
            ...s.fileSearchStateByWorktree,
            [s.activeWorktreeId]: nextExplorerSearchState(current, payload)
          }
        }
      })
    },
    // Settings sends the user here; the panel owns scope, so this asks rather than writes.
    showAiVaultSearch: () =>
      set((s) => ({
        rightSidebarOpen: false,
        bottomToolTab: 'vault' as const,
        bottomToolWorktreeId: s.activeWorktreeId,
        rightSidebarRouteRequestId: s.rightSidebarRouteRequestId + 1,
        rightSidebarRouteFocusesVaultSearch: true,
        aiVaultSearchFocusRequested: true
      })),
    clearAiVaultSearchFocusRequest: () => set({ aiVaultSearchFocusRequested: false }),
    setRightSidebarEffectiveTab: (tab) =>
      set((s) => (s.rightSidebarEffectiveTab === tab ? {} : { rightSidebarEffectiveTab: tab })),
    setActivityBarPosition: (position) => set({ activityBarPosition: position })
  }
}
