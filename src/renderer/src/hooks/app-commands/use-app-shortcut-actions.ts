import { appStoreActions } from '@/store/actions'

const APP_SHORTCUT_ACTIONS = {
  toggleSidebar: appStoreActions.toggleSidebar,
  toggleRightSidebar: appStoreActions.toggleRightSidebar,
  openProjectTool: appStoreActions.openProjectTool,
  toggleProjectTool: appStoreActions.toggleProjectTool,
  closeProjectTool: appStoreActions.closeProjectTool,
  openBottomTool: appStoreActions.openBottomTool,
  toggleBottomTool: appStoreActions.toggleBottomTool,
  closeBottomTool: appStoreActions.closeBottomTool,
  openPluginPanel: appStoreActions.openPluginPanel,
  closePluginPanel: appStoreActions.closePluginPanel,
  setRightSidebarOpen: appStoreActions.setRightSidebarOpen,
  setRightSidebarTab: appStoreActions.setRightSidebarTab,
  showRightSidebarFiles: appStoreActions.showRightSidebarFiles,
  showRightSidebarSearch: appStoreActions.showRightSidebarSearch,
  showLeftProjectFiles: appStoreActions.showLeftProjectFiles,
  showLeftProjectSearch: appStoreActions.showLeftProjectSearch,
  showSourceControl: appStoreActions.showSourceControl,
  openDiffNotesSendMenuForActiveWorktree: appStoreActions.openDiffNotesSendMenuForActiveWorktree
}

export function useAppShortcutActions() {
  return APP_SHORTCUT_ACTIONS
}
