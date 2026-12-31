import { useEffect, useRef, useState } from 'react'
import { Activity, FolderGit2, ListChecks, Plug, Puzzle, Workflow } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { appStoreActions } from '@/store/actions'
import { lazyWithPreload as lazy } from '@/app-shell/startup/lazy-with-retry'
import { rightSidebarPanelLoaders } from '@/components/right-sidebar/right-sidebar-panel-loaders'
import { RightSidebarPanelLoadingState } from '@/components/right-sidebar/RightSidebarPanelLoadingState'
import { RetainedPluginPanels } from '@/components/right-sidebar/plugin-panels/RetainedPluginPanels'
import { usePluginPanels } from '@/store/plugins/catalog/plugin-contribution-catalog'
import { usePluginViewCaptureStore } from '@/store/plugins/capture/plugin-view-capture'
import { isPluginPanelTabKey } from '../../../../shared/plugins/frames/plugin-tab-key'
import { useCancelVaultSearchFocusOnPress } from '@/components/right-sidebar/ai-vault/use-cancel-vault-search-focus-on-press'
import { PanelBottomClose } from 'lucide-react'
import type {
  BottomToolPanelTab,
  BottomToolTab
} from '../../../../shared/ui-chrome/ui-chrome-types'

const ChecksPanel = lazy(rightSidebarPanelLoaders.checks)
const PortsPanel = lazy(rightSidebarPanelLoaders.ports)
const AiVaultSidebarPanel = lazy(rightSidebarPanelLoaders.vault)
const FolderWorkspaceWorktreesPanel = lazy(rightSidebarPanelLoaders.workspaces)
const FolderWorkspacePrChecksPanel = lazy(rightSidebarPanelLoaders.prChecks)
const FolderWorkspaceSourceControlPanel = lazy(rightSidebarPanelLoaders.folderSourceControl)
const BotActivityPanel = lazy(rightSidebarPanelLoaders.botActivity)

function isGenericBottomToolTab(tab: BottomToolPanelTab): tab is BottomToolTab {
  return (
    tab === 'checks' ||
    tab === 'ports' ||
    tab === 'vault' ||
    tab === 'workspaces' ||
    tab === 'pr-checks' ||
    tab === 'folder-source-control'
  )
}

function BottomToolIcon({
  tab,
  className
}: {
  tab: BottomToolPanelTab
  className?: string
}): React.JSX.Element {
  if (isPluginPanelTabKey(tab)) {
    return <Puzzle className={className} aria-hidden />
  }
  if (tab === 'bot-activity') {
    return <Activity className={className} aria-hidden />
  }
  switch (tab as BottomToolTab) {
    case 'checks':
      return <ListChecks className={className} aria-hidden />
    case 'ports':
      return <Plug className={className} aria-hidden />
    case 'vault':
      return <Activity className={className} aria-hidden />
    case 'workspaces':
      return <Workflow className={className} aria-hidden />
    case 'pr-checks':
      return <ListChecks className={className} aria-hidden />
    case 'folder-source-control':
      return <FolderGit2 className={className} aria-hidden />
  }
  return <ListChecks className={className} aria-hidden />
}

export function BottomToolWindow({ worktreeId }: { worktreeId: string }): React.JSX.Element | null {
  const t = useTranslate()
  const tab = useAppStoreKey('bottomToolTab')
  const ownerWorktreeId = useAppStoreKey('bottomToolWorktreeId')
  const activeWorktreeId = useAppStoreKey('activeWorktreeId')
  const routeRequestId = useAppStoreKey('rightSidebarRouteRequestId')
  const routeFocusesVaultSearch = useAppStoreKey('rightSidebarRouteFocusesVaultSearch')
  const settingsFocusRequested = useAppStoreKey('aiVaultSearchFocusRequested')
  const pluginPanels = usePluginPanels()
  const captureWidth = usePluginViewCaptureStore((state) => state.panelWidth)
  const lastRouteRequestId = useRef(routeRequestId)
  const [focusVaultSearch, setFocusVaultSearch] = useState(false)
  useEffect(() => {
    if (lastRouteRequestId.current === routeRequestId) {
      if (!routeFocusesVaultSearch || tab !== 'vault' || settingsFocusRequested) {
        setFocusVaultSearch(false)
      }
      return
    }
    lastRouteRequestId.current = routeRequestId
    setFocusVaultSearch(routeFocusesVaultSearch && tab === 'vault' && !settingsFocusRequested)
  }, [routeRequestId, routeFocusesVaultSearch, tab, settingsFocusRequested])
  useCancelVaultSearchFocusOnPress(focusVaultSearch, setFocusVaultSearch)
  if (!tab || ownerWorktreeId !== worktreeId || activeWorktreeId !== worktreeId) {
    return null
  }
  const genericTitles: Record<BottomToolTab, string> = {
    checks: t('workspaceBottomTools.tools.checks', 'Checks'),
    ports: t('workspaceBottomTools.tools.ports', 'Ports & SSH'),
    vault: t('workspaceBottomTools.tools.vault', 'Agents'),
    workspaces: t('workspaceBottomTools.tools.workspaces', 'Attached worktrees'),
    'pr-checks': t('workspaceBottomTools.tools.prChecks', 'PR Checks'),
    'folder-source-control': t('workspaceBottomTools.tools.folderSourceControl', 'Source Control')
  }
  const pluginTab = isPluginPanelTabKey(tab)
  const title = pluginTab
    ? (pluginPanels.find((panel) => panel.tabKey === tab)?.title ??
      t('rightSidebar.pluginPanel', 'Plugin panel'))
    : tab === 'bot-activity'
      ? t('bots.activity.title', 'Activity')
      : genericTitles[tab as BottomToolTab]
  const collapseLabel = t('workspaceBottomTools.collapseTool', 'Collapse tool window')
  const loading = (loadingTab: BottomToolTab, label: string) => (
    <RightSidebarPanelLoadingState
      tab={loadingTab === 'folder-source-control' ? 'source-control' : loadingTab}
      title={label}
    />
  )
  return (
    <section
      data-bottom-tool-window={tab}
      className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-sidebar"
    >
      <div className="flex h-7 min-h-7 shrink-0 items-center gap-1 border-b border-sidebar-border px-2">
        <button
          type="button"
          data-bottom-tool-title=""
          className="flex min-w-0 flex-1 items-center gap-1.5 rounded-sm px-1 py-0.5 text-start text-xs font-medium text-foreground outline-none hover:bg-accent focus-visible:ring-1 focus-visible:ring-ring"
          title={collapseLabel}
          aria-label={collapseLabel}
          onClick={() => appStoreActions.closeBottomTool()}
        >
          <BottomToolIcon tab={tab} className="size-3.5 shrink-0 text-muted-foreground" />
          <span className="truncate">{title}</span>
        </button>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon-toolbar"
              data-bottom-tool-collapse=""
              aria-label={collapseLabel}
              className="ml-auto shrink-0"
              onClick={() => appStoreActions.closeBottomTool()}
            >
              <PanelBottomClose className="size-4" aria-hidden />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="top" sideOffset={6}>
            {collapseLabel}
          </TooltipContent>
        </Tooltip>
      </div>
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        {isPluginPanelTabKey(tab) ? (
          <div
            data-bottom-plugin-panel=""
            className="flex min-h-0 flex-1 flex-col overflow-hidden"
            style={captureWidth !== null ? { width: captureWidth } : undefined}
          >
            <RetainedPluginPanels shownTabKey={tab} />
          </div>
        ) : tab === 'bot-activity' ? (
          <BotActivityPanel.WithFallback
            fallback={<RightSidebarPanelLoadingState tab="bot-activity" title={title} />}
          />
        ) : isGenericBottomToolTab(tab) && tab === 'checks' ? (
          <ChecksPanel.WithFallback fallback={loading('checks', title)} />
        ) : isGenericBottomToolTab(tab) && tab === 'ports' ? (
          <PortsPanel.WithFallback fallback={loading('ports', title)} isVisible />
        ) : isGenericBottomToolTab(tab) && tab === 'vault' ? (
          <AiVaultSidebarPanel.WithFallback
            fallback={loading('vault', title)}
            focusSearch={focusVaultSearch}
            onFocusSearchHandled={() => setFocusVaultSearch(false)}
          />
        ) : isGenericBottomToolTab(tab) && tab === 'workspaces' ? (
          <FolderWorkspaceWorktreesPanel.WithFallback fallback={loading('workspaces', title)} />
        ) : isGenericBottomToolTab(tab) && tab === 'pr-checks' ? (
          <FolderWorkspacePrChecksPanel.WithFallback
            fallback={loading('pr-checks', title)}
            isVisible
          />
        ) : isGenericBottomToolTab(tab) && tab === 'folder-source-control' ? (
          <FolderWorkspaceSourceControlPanel.WithFallback
            fallback={loading('folder-source-control', title)}
          />
        ) : null}
      </div>
    </section>
  )
}
