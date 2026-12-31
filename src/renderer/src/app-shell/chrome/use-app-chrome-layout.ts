import { useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { useShallow } from '@/store/shallow'
import { SYNC_FIT_PANES_EVENT } from '@/constants/terminal'
import { resolveLeftSidebarStyleVariables } from '@/app-shell/appearance/left-sidebar-appearance'
import { resolveLeftTitlebarChromeLayout } from '@/app-shell/chrome/titlebar-left-chrome'
import { selectWorktreeCreationSurfaceShown } from '@/lib/workspace/creation/worktree-creation-surface'
import {
  isBotWindow,
  isMainWindow,
  isSingleWorkspaceWindow
} from '@/lib/workspace/ownership/window-ownership-client'
import { useAppStore } from '../../store/index'
import { useAppStoreFields, useAppStoreKey } from '@/store/use-app-store-keys'
import { FLOATING_TERMINAL_WORKTREE_ID } from '../../../../shared/workspace/identity/floating-workspace-id'
import { selectActiveTerminalChromeState } from './active-terminal-chrome-selector'
import {
  selectAppRailVisible,
  showsWorkspaceSidebarForView
} from '../../components/app-rail/app-rail-layout'
import {
  hasRequestedBackgroundTerminalWorktreeMount,
  subscribeBackgroundTerminalWorktreeMountRequests
} from '../../components/terminal/workspace-mounting/background-terminal-worktree-mount'

export type AppChromeLayout = ReturnType<typeof useAppChromeLayout>

/** Derive titlebar, tab-strip ownership and surface mount decisions from store state. */
export function useAppChromeLayout() {
  const workspaceWindowMode = isSingleWorkspaceWindow()
  const botWindowMode = isBotWindow()
  const activeView = useAppStoreKey('activeView')
  const savedSidebarOpen = useAppStoreKey('sidebarOpen')
  const sidebarWidth = useAppStoreKey('sidebarWidth')
  // Global pages render in the center; only the manual sidebar toggle hides the list.
  const listHiddenByRailPage = false
  const sidebarOpen = savedSidebarOpen
  // Generic right sidebar is retired; contextual tool windows live in their own hosts.
  const rightSidebarOpen = false
  const rightSidebarTab = 'explorer' as const
  const rightSidebarExplorerView = 'files' as const
  const isFullScreen = useAppStoreKey('isFullScreen')
  const statusBarVisible = useAppStoreKey('statusBarVisible')
  const {
    showTitlebarAppNameSetting,
    leftSidebarAppearanceMode,
    leftSidebarTintColor,
    leftSidebarTintOpacity
  } = useAppStoreFields(
    ['settings'],
    useShallow((s) => ({
      showTitlebarAppNameSetting: s.settings?.showTitlebarAppName,
      leftSidebarAppearanceMode: s.settings?.leftSidebarAppearanceMode,
      leftSidebarTintColor: s.settings?.leftSidebarTintColor,
      leftSidebarTintOpacity: s.settings?.leftSidebarTintOpacity
    }))
  )
  const appRailVisible = useAppStore(selectAppRailVisible) && !workspaceWindowMode
  const activePendingCreationId = useAppStoreKey('activePendingCreationId')
  const startupSessionHydrated = useAppStoreKey('startupSessionHydrated')
  // Booleans only: App owns this hook, and raw active ids would re-render the whole app on every workspace switch.
  const { hasActiveWorktree, hasTabBar, activeTabCanExpand, effectiveActiveTabExpanded } =
    useAppStore(
      useShallow((s) => {
        const chrome = selectActiveTerminalChromeState(s)
        return {
          hasActiveWorktree: chrome.activeWorktreeId !== null,
          hasTabBar: chrome.tabCount >= 2,
          activeTabCanExpand: chrome.activeTabCanExpand,
          effectiveActiveTabExpanded: chrome.effectiveActiveTabExpanded
        }
      })
    )
  const backgroundTerminalMountRequested = useSyncExternalStore(
    subscribeBackgroundTerminalWorktreeMountRequests,
    hasRequestedBackgroundTerminalWorktreeMount,
    hasRequestedBackgroundTerminalWorktreeMount
  )

  const leftSidebarStyle = useMemo(
    () =>
      resolveLeftSidebarStyleVariables(
        leftSidebarAppearanceMode
          ? {
              leftSidebarAppearanceMode,
              leftSidebarTintColor,
              leftSidebarTintOpacity
            }
          : null
      ),
    [leftSidebarAppearanceMode, leftSidebarTintColor, leftSidebarTintOpacity]
  )

  // Floating tabs need workbench unsaved-close/quit protection even without an active workspace.
  const floatingWorkspaceHasTabs = useAppStoreKey(
    'unifiedTabsByWorktree',
    (unifiedTabsByWorktree) =>
      (unifiedTabsByWorktree[FLOATING_TERMINAL_WORKTREE_ID]?.length ?? 0) > 0
  )
  const canMountTerminalWorkbenchNow =
    hasActiveWorktree || backgroundTerminalMountRequested || floatingWorkspaceHasTabs
  // Use state so discarded renders cannot leak the mount latch; the OR below covers this render.
  const [hasMountedTerminalWorkbench, setHasMountedTerminalWorkbench] = useState(false)
  if (canMountTerminalWorkbenchNow && !hasMountedTerminalWorkbench) {
    setHasMountedTerminalWorkbench(true)
  }
  // Lazy-mount for tabs, then retain hidden panes through temporary null selection during sleep/shutdown.
  const shouldMountTerminalWorkbench = canMountTerminalWorkbenchNow || hasMountedTerminalWorkbench
  // Creation owns faux chrome throughout; retain the previous workspace without its real chrome.
  const creationLayoutActive = useAppStore(selectWorktreeCreationSurfaceShown)
  const workspaceChromeActive =
    activeView === 'terminal' && hasActiveWorktree && !creationLayoutActive
  // Every active view keeps the workspace sidebar; secondary windows show a scoped sidebar.
  const showSidebar = showsWorkspaceSidebarForView(activeView)
  // Tasks/Landing keep sidebar-width chrome when open; creation suppresses stacked chrome.
  const stackedSidebarOpen =
    !workspaceChromeActive && !creationLayoutActive && showSidebar && sidebarOpen
  // Creation retains sidebar chrome; workspaceChromeActive gates the workspace tabs.
  const leftTitlebarChromeLayout = useMemo(
    () =>
      resolveLeftTitlebarChromeLayout({
        workspaceChromeActive,
        stackedSidebarOpen,
        creationLayoutActive,
        sidebarOpen
      }),
    [workspaceChromeActive, stackedSidebarOpen, creationLayoutActive, sidebarOpen]
  )

  // Fit terminals before paint in the width-change frame to avoid transient wrong sizes.
  useLayoutEffect(() => {
    window.dispatchEvent(new CustomEvent(SYNC_FIT_PANES_EVENT))
  }, [sidebarOpen, rightSidebarOpen, appRailVisible])

  const titlebarLeftControlsRef = useRef<HTMLDivElement | null>(null)
  const [collapsedSidebarHeaderWidth, setCollapsedSidebarHeaderWidth] = useState(0)
  useLayoutEffect(() => {
    const controls = titlebarLeftControlsRef.current
    if (!controls) {
      return
    }

    const updateWidth = (): void => {
      setCollapsedSidebarHeaderWidth(controls.getBoundingClientRect().width)
    }

    updateWidth()
    const observer = new ResizeObserver(updateWidth)
    observer.observe(controls)
    return () => observer.disconnect()
  }, [
    isFullScreen,
    showTitlebarAppNameSetting,
    showSidebar,
    leftTitlebarChromeLayout.isFloating,
    sidebarOpen,
    appRailVisible
  ])

  const showTitlebarAppName = showTitlebarAppNameSetting !== false
  const effectiveCollapsedSidebarHeaderWidth = appRailVisible ? 0 : collapsedSidebarHeaderWidth
  const showRightSidebarControls = false
  const showTitlebarExpandButton = workspaceChromeActive && !hasTabBar && effectiveActiveTabExpanded
  const statusBarShown = statusBarVisible && !workspaceWindowMode && !isMainWindow()

  return useMemo(
    () => ({
      activeView,
      activePendingCreationId,
      activeTabCanExpand,
      appRailVisible,
      botWindowMode,
      collapsedSidebarHeaderWidth: effectiveCollapsedSidebarHeaderWidth,
      creationLayoutActive,
      // Until the session restore picks the active workspace, "none" only means "not yet": no empty-state flash.
      showLanding:
        activeView === 'terminal' &&
        startupSessionHydrated &&
        !hasActiveWorktree &&
        !creationLayoutActive &&
        !workspaceWindowMode &&
        !botWindowMode,
      isFullScreen,
      leftSidebarStyle,
      leftTitlebarChromeLayout,
      rightSidebarExplorerView,
      rightSidebarOpen,
      rightSidebarTab,
      shouldMountTerminalWorkbench,
      showSidebar,
      // Keep the pending composer in the same viewport as the workspace it hands off to.
      showRightSidebarControls,
      showTitlebarAppName,
      showTitlebarExpandButton,
      // Whether the list shows (the saved state, except collapsed on a rail page).
      sidebarOpen,
      // The user's saved choice and width; rail pages size the titlebar's left segment from them.
      savedSidebarOpen,
      sidebarWidth,
      listHiddenByRailPage,
      stackedSidebarOpen,
      statusBarShown,
      // Retained workbench panes need a separate visibility condition.
      terminalWorkbenchVisible: workspaceChromeActive,
      titlebarLeftControlsRef,
      workspaceChromeActive,
      workspaceWindowMode
    }),
    [
      activePendingCreationId,
      activeTabCanExpand,
      activeView,
      appRailVisible,
      botWindowMode,
      creationLayoutActive,
      effectiveCollapsedSidebarHeaderWidth,
      hasActiveWorktree,
      isFullScreen,
      leftSidebarStyle,
      leftTitlebarChromeLayout,
      listHiddenByRailPage,
      rightSidebarExplorerView,
      rightSidebarOpen,
      rightSidebarTab,
      savedSidebarOpen,
      shouldMountTerminalWorkbench,
      showRightSidebarControls,
      showSidebar,
      showTitlebarAppName,
      showTitlebarExpandButton,
      sidebarOpen,
      sidebarWidth,
      stackedSidebarOpen,
      startupSessionHydrated,
      statusBarShown,
      workspaceChromeActive,
      workspaceWindowMode
    ]
  )
}
