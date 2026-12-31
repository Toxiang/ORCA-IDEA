import { useAppStoreFields } from '@/store/use-app-store-keys'
import { isSecondaryAppWindow } from '@/lib/workspace/ownership/window-ownership-client'

/** The project tree lives only in the left Project panel; the right explorer is never mounted. */
export function selectFileExplorerPanelActive(state: {
  activeView?: string
  leftSidebarView?: 'workspaces' | 'project' | 'commit'
  sidebarOpen: boolean
  rightSidebarOpen: boolean
  rightSidebarTab: string
}): boolean {
  if (isSecondaryAppWindow()) {
    return (
      state.rightSidebarOpen &&
      state.rightSidebarTab === 'explorer' &&
      state.activeView !== 'settings' &&
      state.activeView !== 'activity' &&
      state.activeView !== 'space'
    )
  }
  return (
    state.leftSidebarView === 'project' &&
    state.sidebarOpen &&
    state.activeView !== 'settings' &&
    state.activeView !== 'activity' &&
    state.activeView !== 'space'
  )
}

export function useFileExplorerPanelActive(): boolean {
  return useAppStoreFields(
    ['activeView', 'leftSidebarView', 'sidebarOpen', 'rightSidebarOpen', 'rightSidebarTab'],
    selectFileExplorerPanelActive
  )
}
