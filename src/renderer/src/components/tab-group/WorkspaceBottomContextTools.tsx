import { useMemo } from 'react'
import {
  Activity,
  ChevronDown,
  FolderGit2,
  ListChecks,
  MessagesSquare,
  Plug,
  Puzzle,
  Users,
  Workflow
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { useTranslate } from '@/i18n/use-translate'
import { appStoreActions } from '@/store/actions'
import { useAppStoreFields, useAppStoreKey } from '@/store/use-app-store-keys'
import { useRepoById } from '@/store/repos/use-repository-catalog'
import { physicalWorkspaceOf } from '../../../../shared/workspace/identity/person-workspace-key'
import { parseWorkspaceKey } from '../../../../shared/workspace/identity/workspace-scope'
import { isFolderRepo } from '../../../../shared/repository/repo-kind'
import {
  getPortsPanelOwnerKey,
  portsPanelHostForOwnerKey,
  portsPanelReachesRemoteHost
} from '@/components/right-sidebar/ports/ports-panel-host'
import { useBotForWorkspace, useBotGroupForWorkspace } from '@/components/bots/bot-workspace'
import { useCanViewTeammates } from '@/runtime/teammate-view/teammate-view-owner'
import { useFocusedChatWorkers } from '@/lib/focused-chat-workers'
import { usePluginPanels } from '@/store/plugins/catalog/plugin-contribution-catalog'
import { isBotWindow } from '@/lib/workspace/ownership/window-ownership-identity'
import { selectWorktreeCreationSurfaceShown } from '@/lib/workspace/creation/worktree-creation-surface'
import { findKnownWorktreeById } from '@/store/slices/worktrees/listing/detected-worktree-meta'
import type {
  BottomToolPanelTab,
  BottomToolTab
} from '../../../../shared/ui-chrome/ui-chrome-types'

type ToolEntry = {
  id: BottomToolTab
  label: string
  icon: React.ComponentType<{ className?: string }>
  active: boolean
  moreOnly?: boolean
  onSelect: () => void
}

type BotEntry = {
  id: 'bot-activity' | 'bot-connectors' | 'bot-chats' | 'bot-people'
  label: string
  icon: React.ComponentType<{ className?: string }>
  active: boolean
  onSelect: () => void
}

export function WorkspaceBottomContextTools({
  worktreeId,
  onShowToolGroup
}: {
  worktreeId: string
  onShowToolGroup: () => void
}): React.JSX.Element | null {
  const t = useTranslate()
  const activeWorktreeId = useAppStoreKey('activeWorktreeId')
  const activeWorkspaceKey = useAppStoreKey('activeWorkspaceKey')
  const bottomToolTab = useAppStoreKey('bottomToolTab')
  const bottomToolWorktreeId = useAppStoreKey('bottomToolWorktreeId')
  const rightSidebarOpen = useAppStoreKey('rightSidebarOpen')
  const rightSidebarTab = useAppStoreKey('rightSidebarTab')
  const creatingWorktree = useAppStoreFields(
    ['activeView', 'activePendingCreationId', 'pendingWorktreeCreations'],
    selectWorktreeCreationSurfaceShown
  )
  const worktree = useAppStoreFields(
    [
      'worktreesByRepo',
      'folderWorkspaces',
      'repos',
      'projectGroups',
      'detectedWorktreesByRepo',
      'floatingWorkspacePath'
    ],
    (state) => findKnownWorktreeById(state, worktreeId) ?? null
  )
  const repo = useRepoById(worktree?.repoId ?? null)
  const physical = physicalWorkspaceOf(activeWorkspaceKey ?? activeWorktreeId ?? '')
  const isFolderWorkspace = parseWorkspaceKey(physical)?.type === 'folder'
  const hasMultiRepoGitMembers =
    Boolean(worktree?.taskFolderRoot) &&
    (worktree?.taskFolderMembers?.some((member) => member.kind === 'git') ?? false)
  const isFolder =
    isFolderWorkspace || (repo ? isFolderRepo(repo) && !hasMultiRepoGitMembers : false)
  const hasRemoteHost = useAppStoreFields(
    [
      'settings',
      'runtimeEnvironments',
      'folderWorkspaces',
      'repos',
      'projectGroups',
      'restoredRuntimeHostIdByWorkspaceSessionKey',
      'activeWorktreeId',
      'activeWorkspaceExecutionHostId',
      'worktreesByRepo',
      'detectedWorktreesByRepo',
      'runtimeEnvironmentCatalogHydrated',
      'removedRuntimeEnvironmentIds'
    ],
    (state) =>
      portsPanelReachesRemoteHost(
        portsPanelHostForOwnerKey(getPortsPanelOwnerKey(state, activeWorktreeId))
      )
  )
  const bot = useBotForWorkspace(worktreeId)
  const group = useBotGroupForWorkspace(isFolderWorkspace ? physical : null)
  const canViewTeammates = useCanViewTeammates(bot)
  const hasChatWorkers =
    useFocusedChatWorkers(!creatingWorktree && activeWorktreeId === worktreeId).workers.length >
      0 && !bot
  const pluginSystemEnabled = useAppStoreKey(
    'settings',
    (settings) => settings?.pluginSystemEnabled === true
  )
  const pluginPanels = usePluginPanels()
  const visiblePluginPanels = useMemo(
    () => (pluginSystemEnabled ? pluginPanels : []),
    [pluginPanels, pluginSystemEnabled]
  )
  const bottomActive = (tab: BottomToolTab): boolean =>
    bottomToolTab === tab && bottomToolWorktreeId === worktreeId
  const openBottom = (tab: BottomToolPanelTab): void => {
    const willOpen = !(bottomToolTab === tab && bottomToolWorktreeId === worktreeId)
    if (willOpen) {
      onShowToolGroup()
    }
    appStoreActions.toggleBottomTool(tab)
  }
  const openBot = (tab: BotEntry['id']): void => {
    appStoreActions.setRightSidebarTab(tab)
    appStoreActions.setRightSidebarOpen(true)
  }
  const toolEntries: ToolEntry[] = []
  if (!isFolder) {
    toolEntries.push({
      id: 'checks',
      label: t('workspaceBottomTools.tools.checks', 'Checks'),
      icon: ListChecks,
      active: bottomActive('checks'),
      onSelect: () => openBottom('checks')
    })
  }
  toolEntries.push({
    id: 'ports',
    label: t('workspaceBottomTools.tools.ports', 'Ports & SSH'),
    icon: Plug,
    active: bottomActive('ports'),
    moreOnly: !hasRemoteHost,
    onSelect: () => openBottom('ports')
  })
  toolEntries.push({
    id: 'vault',
    label: t('workspaceBottomTools.tools.vault', 'Agents'),
    icon: Activity,
    active: bottomActive('vault'),
    onSelect: () => openBottom('vault')
  })
  if (isFolderWorkspace) {
    toolEntries.push(
      {
        id: 'workspaces',
        label: t('workspaceBottomTools.tools.workspaces', 'Attached worktrees'),
        icon: Workflow,
        active: bottomActive('workspaces'),
        onSelect: () => openBottom('workspaces')
      },
      {
        id: 'folder-source-control',
        label: t('workspaceBottomTools.tools.folderSourceControl', 'Source Control'),
        icon: FolderGit2,
        active: bottomActive('folder-source-control'),
        onSelect: () => openBottom('folder-source-control')
      },
      {
        id: 'pr-checks',
        label: t('workspaceBottomTools.tools.prChecks', 'PR Checks'),
        icon: ListChecks,
        active: bottomActive('pr-checks'),
        onSelect: () => openBottom('pr-checks')
      }
    )
  }
  const botEntries: BotEntry[] = []
  const isBotPage = bot !== null || group !== null || isBotWindow()
  if (isBotPage) {
    botEntries.push({
      id: 'bot-activity',
      label: bot || group ? t('bots.items.tab', 'Home') : t('bots.activity.title', 'Activity'),
      icon: Activity,
      active: rightSidebarOpen && rightSidebarTab === 'bot-activity',
      onSelect: () => openBot('bot-activity')
    })
    botEntries.push(
      {
        id: 'bot-connectors',
        label: t('bots.connectors.tab', 'Connectors'),
        icon: Plug,
        active: rightSidebarOpen && rightSidebarTab === 'bot-connectors',
        onSelect: () => openBot('bot-connectors')
      },
      {
        id: 'bot-chats',
        label: t('bots.chats.title', 'Chats'),
        icon: MessagesSquare,
        active: rightSidebarOpen && rightSidebarTab === 'bot-chats',
        onSelect: () => openBot('bot-chats')
      }
    )
    if (canViewTeammates) {
      botEntries.push({
        id: 'bot-people',
        label: t('bots.people.tab', 'People'),
        icon: Users,
        active: rightSidebarOpen && rightSidebarTab === 'bot-people',
        onSelect: () => openBot('bot-people')
      })
    }
  } else if (hasChatWorkers) {
    botEntries.push({
      id: 'bot-activity',
      label: t('bots.activity.title', 'Activity'),
      icon: Activity,
      active: bottomToolTab === 'bot-activity' && bottomToolWorktreeId === worktreeId,
      onSelect: () => openBottom('bot-activity')
    })
  }
  const pluginEntries = visiblePluginPanels.map((panel) => ({
    id: panel.tabKey,
    label: panel.title,
    active: bottomToolTab === panel.tabKey && bottomToolWorktreeId === worktreeId,
    onSelect: () => openBottom(panel.tabKey as BottomToolPanelTab)
  }))
  const hasItems = toolEntries.length + botEntries.length + pluginEntries.length > 0
  if (!hasItems) {
    return null
  }
  const moreLabel = t('workspaceBottomTools.moreTools', 'More tools')
  return (
    <>
      {toolEntries
        .filter((entry) => !entry.moreOnly)
        .map((entry) => {
          const Icon = entry.icon
          return (
            <Tooltip key={entry.id}>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-toolbar"
                  className="shrink-0 text-muted-foreground data-[active]:bg-accent data-[active]:text-accent-foreground"
                  data-workspace-context-tool={entry.id}
                  data-active={entry.active ? '' : undefined}
                  aria-label={entry.label}
                  aria-pressed={entry.active}
                  onClick={entry.onSelect}
                >
                  <Icon className="size-4" aria-hidden />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="top" sideOffset={4}>
                {entry.label}
              </TooltipContent>
            </Tooltip>
          )
        })}
      {botEntries.map((entry) => {
        const Icon = entry.icon
        return (
          <Tooltip key={entry.id}>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon-toolbar"
                className="shrink-0 text-muted-foreground data-[active]:bg-accent data-[active]:text-accent-foreground"
                data-workspace-context-tool={entry.id}
                data-active={entry.active ? '' : undefined}
                aria-label={entry.label}
                aria-pressed={entry.active}
                onClick={entry.onSelect}
              >
                <Icon className="size-4" aria-hidden />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="top" sideOffset={4}>
              {entry.label}
            </TooltipContent>
          </Tooltip>
        )
      })}
      <DropdownMenu>
        <Tooltip>
          <TooltipTrigger asChild>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon-toolbar"
                className="shrink-0 text-muted-foreground data-[state=open]:bg-accent data-[state=open]:text-accent-foreground"
                data-workspace-context-tool="more"
                aria-label={moreLabel}
              >
                <ChevronDown className="size-4" aria-hidden />
              </Button>
            </DropdownMenuTrigger>
          </TooltipTrigger>
          <TooltipContent side="top" sideOffset={4}>
            {moreLabel}
          </TooltipContent>
        </Tooltip>
        <DropdownMenuContent align="start" side="top" className="w-60" data-bottom-tools-more="">
          <DropdownMenuLabel>{t('workspaceBottomTools.toolsGroup', 'Tools')}</DropdownMenuLabel>
          {toolEntries.map((entry) => {
            const Icon = entry.icon
            return (
              <DropdownMenuItem
                key={entry.id}
                data-workspace-context-tool-menu={entry.id}
                onSelect={entry.onSelect}
              >
                <Icon className="size-3.5" aria-hidden />
                <span className="truncate">{entry.label}</span>
                {entry.active ? (
                  <span className="ml-auto text-2xs text-muted-foreground">
                    {t('workspaceBottomTools.active', 'Open')}
                  </span>
                ) : null}
              </DropdownMenuItem>
            )
          })}
          {botEntries.length > 0 ? (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuLabel>{t('workspaceBottomTools.botGroup', 'Bot')}</DropdownMenuLabel>
              {botEntries.map((entry) => {
                const Icon = entry.icon
                return (
                  <DropdownMenuItem
                    key={entry.id}
                    data-workspace-context-tool-menu={entry.id}
                    onSelect={entry.onSelect}
                  >
                    <Icon className="size-3.5" aria-hidden />
                    <span className="truncate">{entry.label}</span>
                  </DropdownMenuItem>
                )
              })}
            </>
          ) : null}
          {pluginEntries.length > 0 ? (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuLabel>
                {t('workspaceBottomTools.pluginsGroup', 'Plugin panels')}
              </DropdownMenuLabel>
              {pluginEntries.map((entry) => (
                <DropdownMenuItem
                  key={entry.id}
                  data-workspace-context-tool-menu={entry.id}
                  onSelect={entry.onSelect}
                >
                  <Puzzle className="size-3.5" aria-hidden />
                  <span className="truncate">{entry.label}</span>
                </DropdownMenuItem>
              ))}
            </>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  )
}
