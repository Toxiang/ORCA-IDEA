import type {
  ActiveRightSidebarTab,
  RightSidebarExplorerView
} from '../../../../../shared/ui-chrome/ui-chrome-types'
import { isPluginPanelTabKey } from '../../../../../shared/plugins/frames/plugin-tab-key'
import type { PersistedUIState } from '../../../../../shared/orca-profiles/persisted-ui-state-types'
import type { AppState } from '@/store/types'
import {
  isSecondaryAppWindow,
  isTabWindow
} from '@/lib/workspace/ownership/window-ownership-identity'

export type RightSidebarRoute = {
  rightSidebarTab: ActiveRightSidebarTab
  rightSidebarExplorerView: RightSidebarExplorerView
}

export function isJavaToolTab(tab: unknown): tab is 'maven' | 'database' {
  return tab === 'maven' || tab === 'database'
}

export function rememberJavaToolRoute(
  {
    activeWorktreeId: id,
    activeWorkspaceExecutionHostId: host,
    rightSidebarTabByWorktree
  }: Pick<
    AppState,
    'activeWorktreeId' | 'activeWorkspaceExecutionHostId' | 'rightSidebarTabByWorktree'
  >,
  tab: ActiveRightSidebarTab
): Partial<Pick<AppState, 'rightSidebarTabByWorktree'>> {
  if (
    !id ||
    (host && host !== 'local') ||
    (!isJavaToolTab(tab) && !isJavaToolTab(rightSidebarTabByWorktree[id]))
  ) {
    return {}
  }
  return { rightSidebarTabByWorktree: { ...rightSidebarTabByWorktree, [id]: tab } }
}

/** The Files tree hides under search results; consumers that watch or decorate it treat that like the old search view. */
export function getExplorerTreeView(state: {
  rightSidebarExplorerView: RightSidebarExplorerView
  activeWorktreeId?: string | null
  fileSearchStateByWorktree?: Record<string, { active?: boolean } | undefined>
}): RightSidebarExplorerView {
  const searchState = state.activeWorktreeId
    ? state.fileSearchStateByWorktree?.[state.activeWorktreeId]
    : undefined
  return searchState?.active ? 'search' : state.rightSidebarExplorerView
}

export type NormalizeRightSidebarRouteOptions = {
  /** Drop keys only for known-uninstalled plugins, retaining disabled/unknown-during-hydration routes; render-time resolveRightSidebarEffectiveTab still guards. */
  installedPluginTabKeys?: ReadonlySet<string>
}

export function normalizeRightSidebarRoute(
  tab: unknown,
  options?: NormalizeRightSidebarRouteOptions
): RightSidebarRoute {
  // Why: older builds persisted Search as a standalone activity tab; search now lives in the Files view.
  if (tab === 'search') {
    return { rightSidebarTab: 'explorer', rightSidebarExplorerView: 'files' }
  }
  // Plugin keys are open-ended; validate shape so restart does not reset valid routes to Explorer.
  if (typeof tab === 'string' && isPluginPanelTabKey(tab)) {
    if (options?.installedPluginTabKeys && !options.installedPluginTabKeys.has(tab)) {
      return { rightSidebarTab: 'explorer', rightSidebarExplorerView: 'files' }
    }
    return { rightSidebarTab: tab, rightSidebarExplorerView: 'files' }
  }
  if (
    tab === 'explorer' ||
    tab === 'vault' ||
    tab === 'workspaces' ||
    tab === 'pr-checks' ||
    tab === 'source-control' ||
    tab === 'checks' ||
    tab === 'ports' ||
    isJavaToolTab(tab) ||
    tab === 'bot-activity' ||
    tab === 'bot-automations' ||
    tab === 'bot-connectors' ||
    tab === 'bot-chats' ||
    tab === 'bot-people'
  ) {
    return {
      rightSidebarTab: tab,
      // Why: the Files view searches names and text together; a persisted 'search' view maps to it.
      rightSidebarExplorerView: 'files'
    }
  }
  return { rightSidebarTab: 'explorer', rightSidebarExplorerView: 'files' }
}

export function readPersistedRightSidebarRoute(
  ui: Pick<PersistedUIState, 'rightSidebarTab' | 'rightSidebarOpen'>
): RightSidebarRoute & { rightSidebarOpen: boolean } {
  return {
    ...normalizeRightSidebarRoute(ui.rightSidebarTab),
    rightSidebarOpen:
      typeof ui.rightSidebarOpen === 'boolean' ? ui.rightSidebarOpen : !isTabWindow()
  }
}

export function migrateRightSidebarExplorer(route: RightSidebarRoute) {
  return !isSecondaryAppWindow() && route.rightSidebarTab === 'explorer'
    ? { rightSidebarTab: 'vault' as const, rightSidebarOpen: false }
    : null
}

/** Generic right sidebar is retired: old saved routes must not reopen a right column. */
export function retiredRightSidebarHydrationFields(
  source: 'startup' | 'startup-fallback' | 'sync',
  state: Pick<AppState, 'rightSidebarOpen' | 'rightSidebarTab' | 'rightSidebarExplorerView'>
): Pick<AppState, 'rightSidebarOpen' | 'rightSidebarTab' | 'rightSidebarExplorerView'> {
  return source === 'sync'
    ? {
        rightSidebarOpen: state.rightSidebarOpen,
        rightSidebarTab: state.rightSidebarTab,
        rightSidebarExplorerView: state.rightSidebarExplorerView
      }
    : {
        rightSidebarOpen: false,
        rightSidebarTab: 'explorer' as const,
        rightSidebarExplorerView: 'files' as const
      }
}
