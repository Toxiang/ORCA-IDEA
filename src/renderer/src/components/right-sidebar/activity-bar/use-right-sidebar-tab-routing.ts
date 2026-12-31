import { useEffect, useLayoutEffect, useRef } from 'react'
import { useAppStore } from '@/store/index'
import { useAppStoreEntry, useAppStoreKey } from '@/store/use-app-store-keys'
import type { ActiveRightSidebarTab } from '../../../../../shared/ui-chrome/ui-chrome-types'
import {
  normalizeRightSidebarRoute,
  isJavaToolTab
} from '@/store/slices/right-sidebar/right-sidebar-route'
import { resolveRightSidebarEffectiveTab } from './right-sidebar-effective-tab'
import { useInstalledPluginRouteReconciliation } from '../plugin-panels/use-installed-plugin-route-reconciliation'
import type { RightSidebarActivityItems } from './use-right-sidebar-activity-items'
import { openBotConnectorPage } from '@/components/bots/bot-connector-page'
import { endSharedBotPendingOpen } from '@/lib/shared-bot-pending-open'
import { appStoreActions } from '@/store/actions'
import { selectWorktreeCreationSurfaceShown } from '@/lib/workspace/creation/worktree-creation-surface'

// The last route request the panel saw, kept across unmounts: Settings unmounts it, and a request
// made while closed or in Settings (open a bot's Connectors) is still new when the panel mounts.
let seenRouteRequestId = 0
const rememberedJavaToolOpen = new Map<string, boolean>()

export type RightSidebarTabRouting = {
  effectiveTab: ActiveRightSidebarTab
  selectActivityTab: (tab: ActiveRightSidebarTab, fromKeyboard: boolean) => void
}

// Read the route without consuming a request or starting panel watchers while the shell loads.
export function useRightSidebarTabSelection(
  {
    visibleItems,
    activeFolderWorkspaceKey,
    javaWorkspaceId,
    pluginSystemEnabled,
    pluginFetchStatus,
    installedPluginTabKeys,
    isBotPage
  }: RightSidebarActivityItems,
  lastRequestId = seenRouteRequestId,
  rememberedFolderTab?: ActiveRightSidebarTab
) {
  const rightSidebarTab = useAppStoreKey('rightSidebarTab')
  const rightSidebarRouteRequestId = useAppStoreKey('rightSidebarRouteRequestId')
  const linkedFolderActive = useAppStoreKey(
    'linkedExplorerFolder',
    (folder) =>
      folder?.shownInWorktreeId === javaWorkspaceId &&
      folder?.routeRequestId === rightSidebarRouteRequestId
  )
  const rememberedJavaTab = useAppStoreEntry('rightSidebarTabByWorktree', javaWorkspaceId ?? null)
  // Preserve stored routes when hidden; folder effective-tab memory keeps parent overviews, while authoritative installed-panel keys discard uninstalled plugin routes.
  const normalizedActiveTab = normalizeRightSidebarRoute(rightSidebarTab, {
    installedPluginTabKeys:
      pluginSystemEnabled && pluginFetchStatus === 'ready' ? installedPluginTabKeys : undefined
  }).rightSidebarTab
  const requestedFolderTab =
    activeFolderWorkspaceKey && rightSidebarRouteRequestId !== lastRequestId
      ? normalizedActiveTab
      : null
  const effectiveTab = resolveRightSidebarEffectiveTab({
    normalizedActiveTab: isJavaToolTab(normalizedActiveTab) ? 'explorer' : normalizedActiveTab,
    visibleItems,
    activeFolderWorkspaceKey,
    rememberedFolderTab: requestedFolderTab ?? rememberedFolderTab,
    leadWithFirstTab: isBotPage
  })
  const restoreJavaTool =
    isJavaToolTab(rememberedJavaTab) &&
    !linkedFolderActive &&
    (rightSidebarRouteRequestId === lastRequestId || normalizedActiveTab === rememberedJavaTab) &&
    visibleItems.some((item) => item.id === rememberedJavaTab)

  return {
    effectiveTab: restoreJavaTool ? rememberedJavaTab : effectiveTab,
    normalizedActiveTab,
    rightSidebarTab,
    rightSidebarRouteRequestId
  }
}

export function useRightSidebarTabRouting(
  items: RightSidebarActivityItems
): RightSidebarTabRouting {
  const { visibleItems, activeFolderWorkspaceKey, pluginSystemEnabled, pluginFetchStatus } = items
  const rememberedFolderTabByWorkspaceKeyRef = useRef<Record<string, ActiveRightSidebarTab>>({})
  const lastRightSidebarRouteRequestIdRef = useRef(seenRouteRequestId)
  const { effectiveTab, normalizedActiveTab, rightSidebarTab, rightSidebarRouteRequestId } =
    useRightSidebarTabSelection(
      items,
      lastRightSidebarRouteRequestIdRef.current,
      activeFolderWorkspaceKey
        ? rememberedFolderTabByWorkspaceKeyRef.current[activeFolderWorkspaceKey]
        : undefined
    )
  const setRightSidebarTab = appStoreActions.setRightSidebarTab
  const showRightSidebarFiles = appStoreActions.showRightSidebarFiles
  const setRightSidebarEffectiveTab = appStoreActions.setRightSidebarEffectiveTab
  const javaWorkspaceId = items.javaWorkspaceId ?? null
  const rememberedJavaTab = useAppStoreEntry('rightSidebarTabByWorktree', javaWorkspaceId)
  const open = useAppStoreKey('rightSidebarOpen')
  const lastJavaWorkspaceId = useRef<string | null>(null)

  useLayoutEffect(() => {
    const switched = lastJavaWorkspaceId.current !== javaWorkspaceId
    lastJavaWorkspaceId.current = javaWorkspaceId
    if (!javaWorkspaceId || !isJavaToolTab(rememberedJavaTab)) {
      return
    }
    const rememberedOpen = rememberedJavaToolOpen.get(javaWorkspaceId)
    if (
      switched &&
      rememberedOpen !== undefined &&
      rememberedOpen !== open &&
      rightSidebarRouteRequestId === lastRightSidebarRouteRequestIdRef.current
    ) {
      appStoreActions.setRightSidebarOpen(rememberedOpen)
      return
    }
    if (isJavaToolTab(effectiveTab) || !open) {
      rememberedJavaToolOpen.set(javaWorkspaceId, open)
    }
  }, [effectiveTab, javaWorkspaceId, open, rememberedJavaTab, rightSidebarRouteRequestId])

  useInstalledPluginRouteReconciliation({
    pluginSystemEnabled,
    fetchStatus: pluginFetchStatus,
    storedTab: rightSidebarTab,
    normalizedTab: normalizedActiveTab,
    setStoredTab: setRightSidebarTab
  })

  // Watch the displayed panel, including fallbacks for hidden stored tabs.
  // Creation shows a placeholder under a plain strip; publishing its fallback tab would start that tab's watchers.
  const creatingWorktree = useAppStore(selectWorktreeCreationSurfaceShown)
  useEffect(() => {
    if (!creatingWorktree) {
      setRightSidebarEffectiveTab(effectiveTab)
    }
  }, [creatingWorktree, effectiveTab, setRightSidebarEffectiveTab])
  useEffect(() => () => setRightSidebarEffectiveTab(null), [setRightSidebarEffectiveTab])

  useEffect(() => {
    lastRightSidebarRouteRequestIdRef.current = rightSidebarRouteRequestId
    seenRouteRequestId = rightSidebarRouteRequestId
  }, [rightSidebarRouteRequestId])

  useEffect(() => {
    if (
      !activeFolderWorkspaceKey ||
      isJavaToolTab(effectiveTab) ||
      !visibleItems.some((item) => item.id === effectiveTab)
    ) {
      return
    }
    rememberedFolderTabByWorkspaceKeyRef.current[activeFolderWorkspaceKey] = effectiveTab
  }, [activeFolderWorkspaceKey, effectiveTab, visibleItems])
  const selectActivityTab = (tab: ActiveRightSidebarTab, fromKeyboard: boolean): void => {
    // The user picked another panel: a remembered shared-agent click no longer holds this one.
    if (tab !== effectiveTab) {
      endSharedBotPendingOpen()
    }
    if (activeFolderWorkspaceKey && !isJavaToolTab(tab)) {
      rememberedFolderTabByWorkspaceKeyRef.current[activeFolderWorkspaceKey] = tab
    }
    if (tab === 'explorer') {
      showRightSidebarFiles()
      return
    }
    // Connectors again, while it shows a connector's page: back to the list.
    if (tab === 'bot-connectors' && effectiveTab === 'bot-connectors') {
      openBotConnectorPage(null)
    }
    // A mouse switch leaves focus where it is (#46611); keyboard activation moves into Agents search.
    setRightSidebarTab(tab, { focusVaultSearch: fromKeyboard })
  }

  return { effectiveTab, selectActivityTab }
}
