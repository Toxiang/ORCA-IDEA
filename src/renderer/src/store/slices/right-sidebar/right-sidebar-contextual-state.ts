import { isPluginPanelTabKey } from '../../../../../shared/plugins/frames/plugin-tab-key'
import type {
  BottomToolTab,
  BottomToolPanelTab,
  ProjectToolTab
} from '../../../../../shared/ui-chrome/ui-chrome-types'
import type { EditorGet, EditorSet } from '../editor/types/editor-set-get'

export type RightSidebarContextualState = {
  bottomToolTab: BottomToolPanelTab | null
  bottomToolWorktreeId: string | null
  bottomToolRatio: number
  projectToolTab: ProjectToolTab | null
  projectToolWorktreeId: string | null
  projectToolOpen: boolean
  openProjectTool: (tab: ProjectToolTab) => void
  toggleProjectTool: (tab: ProjectToolTab) => void
  collapseProjectTool: () => void
  closeProjectTool: () => void
  openBottomTool: (tab: BottomToolPanelTab, options?: { focusVaultSearch?: boolean }) => void
  toggleBottomTool: (tab: BottomToolPanelTab) => void
  closeBottomTool: () => void
  setBottomToolRatio: (ratio: number) => void
  openPluginPanel: (tabKey: string) => void
  closePluginPanel: () => void
}

export function isProjectToolTab(tab: unknown): tab is ProjectToolTab {
  return tab === 'maven' || tab === 'database'
}

export function isBottomToolTab(tab: unknown): tab is BottomToolTab {
  return (
    tab === 'checks' ||
    tab === 'ports' ||
    tab === 'vault' ||
    tab === 'workspaces' ||
    tab === 'pr-checks' ||
    tab === 'folder-source-control'
  )
}

export function createRightSidebarContextualState(
  set: EditorSet,
  get: EditorGet
): RightSidebarContextualState {
  return {
    bottomToolTab: null,
    bottomToolWorktreeId: null,
    bottomToolRatio: 0.42,
    projectToolTab: null,
    projectToolWorktreeId: null,
    projectToolOpen: false,
    openProjectTool: (tab) =>
      set((s) => ({
        projectToolTab: tab,
        projectToolWorktreeId: s.activeWorktreeId,
        projectToolOpen: true,
        rightSidebarOpen: false,
        rightSidebarRouteRequestId: s.rightSidebarRouteRequestId + 1
      })),
    toggleProjectTool: (tab) => {
      const state = get()
      if (state.projectToolTab === tab && state.projectToolWorktreeId === state.activeWorktreeId) {
        if (state.projectToolOpen) {
          set({ projectToolOpen: false })
          return
        }
        state.openProjectTool(tab)
        return
      }
      state.openProjectTool(tab)
    },
    collapseProjectTool: () => set({ projectToolOpen: false }),
    closeProjectTool: () =>
      set({ projectToolOpen: false, projectToolTab: null, projectToolWorktreeId: null }),
    openBottomTool: (tab, options) =>
      set((s) => ({
        bottomToolTab: tab,
        bottomToolWorktreeId: s.activeWorktreeId,
        rightSidebarRouteRequestId: s.rightSidebarRouteRequestId + 1,
        rightSidebarRouteFocusesVaultSearch: tab === 'vault' && options?.focusVaultSearch === true
      })),
    toggleBottomTool: (tab) => {
      const state = get()
      if (state.bottomToolTab === tab && state.bottomToolWorktreeId === state.activeWorktreeId) {
        set({ bottomToolTab: null, bottomToolWorktreeId: null })
        return
      }
      state.openBottomTool(tab)
    },
    closeBottomTool: () => set({ bottomToolTab: null, bottomToolWorktreeId: null }),
    setBottomToolRatio: (bottomToolRatio) => set({ bottomToolRatio }),
    openPluginPanel: (tabKey) =>
      set((s) => ({
        bottomToolTab: tabKey as BottomToolPanelTab,
        bottomToolWorktreeId: s.activeWorktreeId,
        rightSidebarRouteRequestId: s.rightSidebarRouteRequestId + 1
      })),
    closePluginPanel: () =>
      set((s) => ({
        ...(s.bottomToolTab !== null && isPluginPanelTabKey(s.bottomToolTab)
          ? { bottomToolTab: null, bottomToolWorktreeId: null }
          : {}),
        ...(isPluginPanelTabKey(s.rightSidebarTab)
          ? { rightSidebarOpen: false, rightSidebarTab: 'explorer' as const }
          : {})
      }))
  }
}
