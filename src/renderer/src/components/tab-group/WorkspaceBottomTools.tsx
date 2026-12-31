import { useRef, useState } from 'react'
import { Bug, GitGraph, Hammer, PanelBottomClose, Play, Terminal } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStore } from '@/store/index'
import { appStoreActions } from '@/store/actions'
import { useAppStoreFields, useAppStoreKey } from '@/store/use-app-store-keys'
import { openGitGraph } from '@/lib/source-control/graph/git-graph-tab'
import { ensureBottomToolGroup } from '@/lib/workspace/bottom-tool-group'
import { useGitGraphSupport } from '@/components/right-sidebar/source-control/sync/git-graph-open-button'
import { openNewTerminalTabInWorkspace } from '@/store/terminals/tabs/creation/terminal-active-workspace-creation'
import { focusTerminalTabSurface } from '@/components/terminal-pane/input/focus/focus-terminal-tab-surface'
import { attachSidewaysWheel } from '../tab-bar/strip/tab-strip-scroll-metrics'
import { GitBlameStatusSegment } from '../status-bar/GitBlameStatusSegment'
import { WorkspaceDevelopmentModeSegment } from '../status-bar/WorkspaceDevelopmentModeSegment'
import { JavaNavigationStatusSegment } from '../status-bar/JavaNavigationStatusSegment'
import { WorkspaceBottomStatusMenu } from './WorkspaceBottomStatusMenu'
import { WorkspaceBottomContextTools } from './WorkspaceBottomContextTools'

type TaskPaneButton = { id: string; open: boolean; onToggle: () => void }

export function WorkspaceBottomTools({
  worktreeId,
  groupId,
  expanded,
  showWorkspaceTools,
  buildPane,
  runPane,
  onShowToolGroup,
  onCollapse
}: {
  worktreeId: string
  groupId?: string
  expanded: boolean
  showWorkspaceTools: boolean
  buildPane?: TaskPaneButton
  runPane?: TaskPaneButton & { debug: boolean }
  onShowToolGroup: () => void
  onCollapse: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const terminalLabel = t('components.tabGroup.splitPaneLanding.terminal', 'Terminal')
  const graphLabel = t('gitGraph.title', 'Git Graph')
  const hideLabel = t('activityBar.hide', 'Hide')
  const buildLabel = t('javaWorkspace.build.title', 'Build')
  const runLabel = runPane?.debug
    ? t('javaRun.launch.debug', 'Debug')
    : t('javaRun.launch.run', 'Run')
  const terminalButton = useRef<HTMLButtonElement>(null)
  const [openingTerminal, setOpeningTerminal] = useState(false)
  const hostId = useAppStoreKey('activeWorkspaceExecutionHostId')
  const graph = useGitGraphSupport(worktreeId, showWorkspaceTools, hostId ?? undefined)
  const activeBottomTab = useAppStoreFields(
    ['activeWorktreeId', 'groupsByWorktree', 'unifiedTabsByWorktree'],
    (state) => {
      if (!groupId || state.activeWorktreeId !== worktreeId) {
        return null
      }
      const group = state.groupsByWorktree[worktreeId]?.find((item) => item.id === groupId)
      const tab = group?.activeTabId
        ? state.unifiedTabsByWorktree[worktreeId]?.find((item) => item.id === group.activeTabId)
        : undefined
      return tab?.contentType ?? null
    }
  )
  const bottomToolTab = useAppStoreKey('bottomToolTab')
  const bottomToolWorktreeId = useAppStoreKey('bottomToolWorktreeId')
  const activeBottomToolWindow = bottomToolTab !== null && bottomToolWorktreeId === worktreeId
  const activeBottomTool = activeBottomToolWindow ? null : activeBottomTab
  const buildOpen = !activeBottomToolWindow && Boolean(buildPane?.open)
  const runOpen = !activeBottomToolWindow && Boolean(runPane?.open)

  async function openTerminal(): Promise<void> {
    const targetGroup = ensureBottomToolGroup(worktreeId)
    if (!targetGroup) {
      return
    }
    onShowToolGroup()
    const state = useAppStore.getState()
    const terminalTabs = state.unifiedTabsByWorktree[worktreeId]?.filter(
      (tab) => tab.groupId === targetGroup && tab.contentType === 'terminal'
    )
    const group = state.groupsByWorktree[worktreeId]?.find((item) => item.id === targetGroup)
    const existing = terminalTabs?.find((tab) => tab.id === group?.activeTabId) ?? terminalTabs?.[0]
    if (existing) {
      appStoreActions.activateTab(existing.id, { worktreeId })
      focusTerminalTabSurface(existing.entityId)
      return
    }
    setOpeningTerminal(true)
    try {
      await openNewTerminalTabInWorkspace(useAppStore.getState, worktreeId, targetGroup)
    } catch (error) {
      appStoreActions.closeEmptyGroup(worktreeId, targetGroup)
      toast.error(error instanceof Error ? error.message : String(error))
    } finally {
      setOpeningTerminal(false)
    }
  }

  return (
    <div
      data-workspace-bottom-tools=""
      className="@container/bottom-tools flex h-7 min-w-0 shrink-0 items-center gap-1.5 border-t border-sidebar-border bg-(--shell-frame) px-1"
    >
      <div
        ref={attachSidewaysWheel}
        data-workspace-bottom-tools-left=""
        className="scrollbar-none flex min-w-0 shrink-0 items-center gap-1.5 overflow-x-auto"
      >
        {showWorkspaceTools && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                ref={terminalButton}
                variant="ghost"
                size="icon-toolbar"
                className="shrink-0 text-muted-foreground data-[active]:bg-accent data-[active]:text-accent-foreground"
                disabled={openingTerminal}
                data-workspace-tool="terminal"
                data-active={activeBottomTool === 'terminal' ? '' : undefined}
                aria-label={terminalLabel}
                aria-pressed={activeBottomTool === 'terminal'}
                onClick={() => void openTerminal()}
              >
                <Terminal className="size-4" aria-hidden />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="top" sideOffset={4}>
              {terminalLabel}
            </TooltipContent>
          </Tooltip>
        )}
        {showWorkspaceTools && graph.support === true && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon-toolbar"
                className="shrink-0 text-muted-foreground data-[active]:bg-accent data-[active]:text-accent-foreground"
                data-workspace-tool="git-graph"
                data-active={activeBottomTool === 'git-graph' ? '' : undefined}
                aria-label={graphLabel}
                aria-pressed={activeBottomTool === 'git-graph'}
                onClick={() => {
                  onShowToolGroup()
                  void openGitGraph(
                    worktreeId,
                    () => groupId,
                    worktreeId,
                    hostId ?? undefined
                  ).catch((error) =>
                    toast.error(error instanceof Error ? error.message : String(error))
                  )
                }}
              >
                <GitGraph className="size-4" aria-hidden />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="top" sideOffset={4}>
              {graphLabel}
            </TooltipContent>
          </Tooltip>
        )}
        {buildPane && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon-toolbar"
                className="shrink-0 text-muted-foreground aria-expanded:bg-accent aria-expanded:text-accent-foreground"
                data-workspace-tool="build"
                aria-label={buildLabel}
                aria-expanded={buildOpen}
                aria-controls={buildOpen ? buildPane.id : undefined}
                onClick={buildPane.onToggle}
              >
                <Hammer className="size-4" aria-hidden />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="top" sideOffset={4}>
              {buildLabel}
            </TooltipContent>
          </Tooltip>
        )}
        {runPane && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon-toolbar"
                className="shrink-0 text-muted-foreground aria-expanded:bg-accent aria-expanded:text-accent-foreground"
                data-workspace-tool={runPane.debug ? 'debug' : 'run'}
                aria-label={runLabel}
                aria-expanded={runOpen}
                aria-controls={runOpen ? runPane.id : undefined}
                onClick={runPane.onToggle}
              >
                {runPane.debug ? (
                  <Bug className="size-4" aria-hidden />
                ) : (
                  <Play className="size-4" aria-hidden />
                )}
              </Button>
            </TooltipTrigger>
            <TooltipContent side="top" sideOffset={4}>
              {runLabel}
            </TooltipContent>
          </Tooltip>
        )}
        {showWorkspaceTools ? (
          <WorkspaceBottomContextTools worktreeId={worktreeId} onShowToolGroup={onShowToolGroup} />
        ) : null}
        {!buildOpen &&
          !runOpen &&
          !activeBottomToolWindow &&
          showWorkspaceTools &&
          groupId &&
          expanded && (
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon-toolbar"
                  className="shrink-0 text-muted-foreground"
                  aria-label={hideLabel}
                  aria-controls={`bottom-tools-${groupId}`}
                  data-workspace-tool="collapse"
                  onClick={() => {
                    onCollapse()
                    terminalButton.current?.focus({ preventScroll: true })
                  }}
                >
                  <PanelBottomClose className="size-4" aria-hidden />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="top" sideOffset={4}>
                {hideLabel}
              </TooltipContent>
            </Tooltip>
          )}
      </div>
      <div
        data-workspace-bottom-status=""
        className="flex min-w-0 flex-1 items-center justify-end gap-0.5 overflow-hidden"
      >
        <GitBlameStatusSegment />
        <span
          aria-hidden
          data-workspace-bottom-divider=""
          className="mx-0.5 h-3.5 w-px shrink-0 bg-sidebar-border"
        />
        <WorkspaceDevelopmentModeSegment />
        <JavaNavigationStatusSegment />
        <span
          aria-hidden
          data-workspace-bottom-divider=""
          className="mx-0.5 h-3.5 w-px shrink-0 bg-sidebar-border"
        />
        <WorkspaceBottomStatusMenu />
      </div>
    </div>
  )
}
