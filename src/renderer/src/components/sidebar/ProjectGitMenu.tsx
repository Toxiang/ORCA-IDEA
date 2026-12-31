import { ChangedFilesSubmenu } from './ChangedFilesSubmenu'
import { useRef, useState } from 'react'
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  GitBranch,
  GitCommitHorizontal,
  GitGraph,
  GitMerge,
  GitPullRequest,
  Plus,
  RefreshCw,
  Tag,
  Download,
  ListTree,
  History,
  Undo2,
  Archive,
  FileDiff,
  Network
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger
} from '@/components/ui/dropdown-menu'
import { useTranslate } from '@/i18n/use-translate'
import { appStoreActions } from '@/store/actions'
import { openGitGraph } from '@/lib/source-control/graph/git-graph-tab'
import { SourceControlBranchPicker } from '@/components/right-sidebar/source-control/branches/SourceControlBranchPicker'
import { SourceControlDiscardDialog } from '@/components/right-sidebar/source-control/commit/discard-dialog'
import { useSourceControlPanelModel } from '@/components/right-sidebar/source-control/panel/use-panel-model'
import { useGitGraphSupport } from '@/components/right-sidebar/source-control/sync/git-graph-open-button'
import { getFileExplorerOperationOwnerFromState } from '@/components/right-sidebar/file-explorer/navigation/file-explorer-operation-owner'
import { fileExplorerOwnerReadOnly } from '@/components/right-sidebar/file-explorer/tree/file-explorer-types'
import { useAppStoreFields } from '@/store/use-app-store-keys'
import { launchAddProjectMenuAction } from './project-admission/menu/launch-add-project-menu-action'
import { getRepoExecutionHostId } from '../../../../shared/execution-host/execution-host'
import type { WorkspaceGitTool } from '../../../../shared/git/commands/workspace-git-tool'
import { getUnstageAllPaths } from '../../../../shared/source-control/listing/source-control-discard-all-sequence'
import { WorkspaceGitDialog, gitToolNames, localGitTools } from './WorkspaceGitDialog'
import { LeftSidebarModeSwitch } from './LeftSidebarModeSwitch'
import {
  buildProjectRemoteActions,
  openProjectRemotes,
  openProjectUpdatePull
} from './project-git-menu-ide'

export default function WorkspaceGitMenu({ workspaceId }: { workspaceId: string }) {
  const t = useTranslate()
  const model = useSourceControlPanelModel({ forceWorkingTreeScope: true })
  const { activeWorktreeId, activeWorktree, activeRepo, activeRepoTarget, grouped } = model
  const readOnly = useAppStoreFields(
    [
      'activeWorktreeId',
      'activeWorkspaceExecutionHostId',
      'detectedWorktreesByRepo',
      'folderWorkspaces',
      'projectGroups',
      'repos',
      'restoredRuntimeHostIdByWorkspaceSessionKey',
      'settings',
      'worktreesByRepo'
    ],
    (state) =>
      fileExplorerOwnerReadOnly(getFileExplorerOperationOwnerFromState(state, activeWorktreeId))
  )
  const hostId =
    activeWorktree?.hostId ?? (activeRepo ? getRepoExecutionHostId(activeRepo) : undefined)
  const graph = useGitGraphSupport(
    activeWorktreeId ?? '',
    Boolean(activeRepoTarget) && !readOnly,
    hostId
  )
  const [picker, setPicker] = useState<'branches' | 'create' | null>(null)
  const [tool, setTool] = useState<WorkspaceGitTool | null>(null)
  const next = useRef<(() => void) | null>(null)
  if (
    activeWorktreeId !== workspaceId ||
    !activeWorktree ||
    !activeRepo ||
    !activeRepoTarget ||
    model.isFolder ||
    readOnly
  ) {
    return null
  }
  const local = Boolean(localGitTools(model))
  const names = gitToolNames(t)
  const commit = () => {
    appStoreActions.setSidebarOpen(true)
    appStoreActions.setLeftSidebarView('commit')
  }
  const busy =
    model.isAbortingOperation ||
    model.isCommitting ||
    model.isExecutingBulk ||
    model.isRemoteOperationActive ||
    model.prGenerating ||
    model.isCreatingPr ||
    model.isCreatePrIntentInFlight
  const branch =
    model.branchName ||
    (model.gitIdentityDisplay?.kind === 'detached'
      ? model.gitIdentityDisplay.sourceControlLabel
      : 'HEAD')
  const { push, pull, fetch } = buildProjectRemoteActions({
    model,
    busy,
    local,
    activeWorktreeId,
    icons: { push: ArrowUp, pull: ArrowDown, fetch: RefreshCw },
    t
  })
  const showCommit = {
    label: t('editorPreview.leftSidebar.commit', '提交'),
    icon: GitCommitHorizontal,
    invoke: commit
  }
  const create = {
    label: t('components.workspaceGit.create', 'New branch'),
    icon: Plus,
    invoke: () => setPicker('create')
  }
  const quick = {
    create: picker === 'create',
    upstream: model.remoteStatusForActions?.upstreamName ?? undefined,
    actions: [
      showCommit,
      {
        ...pull,
        label: t('components.workspaceGit.update', 'Update project (pull)'),
        invoke: () =>
          local &&
          openProjectUpdatePull({
            activeWorktreeId,
            worktreePath: model.worktreePath,
            refresh: () => {
              void model.refreshActiveGitStatusAfterMutation()
            }
          })
      },
      push,
      fetch,
      create,
      ...(local
        ? [{ label: names.checkout, icon: Tag, disabled: busy, invoke: () => setTool('checkout') }]
        : [])
    ]
  }
  const rebase = model.dropdownItems.find((item) => item.kind === 'rebase_base')
  const unstaged = grouped.unstaged
  const stagedPaths = getUnstageAllPaths(grouped.staged)
  const toolItem = (kind: WorkspaceGitTool, Icon: React.ElementType) =>
    local && (
      <DropdownMenuItem
        data-git-tool={kind}
        disabled={busy}
        onSelect={() => {
          if (kind === 'remotes') {
            const opened = openProjectRemotes({
              activeWorktreeId,
              worktreePath: model.worktreePath,
              refresh: () => {
                void model.refreshActiveGitStatusAfterMutation()
              }
            })
            if (opened) {
              return
            }
          }
          setTool(kind)
        }}
      >
        <Icon />
        {names[kind]}…
      </DropdownMenuItem>
    )
  const pick = (mode: 'branches' | 'create') => {
    next.current = () => setPicker(mode)
  }
  const menu = (
    <span className="flex min-w-0 max-w-[62%] items-center">
      <DropdownMenu
        onOpenChange={(open) => {
          if (open && model.worktreePath) {
            void model
              .fetchUpstreamStatus(
                activeWorktreeId,
                model.worktreePath,
                model.activeConnectionId ?? undefined,
                activeWorktree.pushTarget,
                { runtimeTarget: activeRepoTarget, includeBranchRouting: true }
              )
              .catch(() => {})
          }
        }}
      >
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="ghost-muted"
            size="strip-pill"
            className="min-w-0 max-w-full"
            title={branch}
            data-testid="source-control-git-menu-trigger"
            data-project-git-menu-trigger=""
            aria-label={t('components.workspaceGit.menuLabel', 'Git actions: {{branch}}', {
              branch
            })}
          >
            <GitBranch className="size-3" />
            <span className="truncate">{branch}</span>
            <ChevronDown className="size-3" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="start"
          className="w-64 max-h-[min(90vh,var(--radix-dropdown-menu-content-available-height))] overflow-y-auto"
          data-source-control-git-menu=""
          onCloseAutoFocus={(event) => {
            const show = next.current
            if (show) {
              event.preventDefault()
              next.current = null
              show()
            }
          }}
        >
          <DropdownMenuItem onSelect={commit}>
            <GitCommitHorizontal className="text-status-success" />
            {showCommit.label}…
            <span className="ms-auto max-w-28 truncate text-xs text-muted-foreground">
              {branch}
            </span>
          </DropdownMenuItem>
          {[push, pull, fetch].map((item) => (
            <DropdownMenuItem
              key={item.kind}
              data-git-menu-action={item.kind}
              title={item.title}
              disabled={item.disabled}
              onSelect={item.invoke}
            >
              <item.icon
                className={item.kind === 'push' ? 'text-status-success' : 'text-muted-foreground'}
              />
              {item.label}
              {item.status && (
                <span className="ms-auto truncate text-2xs text-muted-foreground">
                  {item.status}
                </span>
              )}
            </DropdownMenuItem>
          ))}
          <DropdownMenuSeparator />
          {toolItem('merge', GitMerge)}
          {rebase?.kind === 'rebase_base' ? (
            <DropdownMenuItem
              disabled={busy || rebase.disabled}
              title={rebase.title}
              onSelect={() => model.handleActionInvoke('rebase_base')}
            >
              <History />
              {rebase.label}
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem disabled>
              <History />
              {t('components.workspaceGit.rebase', 'Rebase onto base branch')}
            </DropdownMenuItem>
          )}
          <DropdownMenuItem onSelect={() => pick('branches')}>
            <GitBranch className="text-status-success" />
            {t('components.sourceControlGitMenu.branches', 'Branches')}…
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => pick('create')}>
            <Plus />
            {create.label}…
          </DropdownMenuItem>
          {toolItem('tag', Tag)}
          {toolItem('reset', History)}
          <DropdownMenuSeparator />
          {graph.support === true && (
            <DropdownMenuItem
              onSelect={() => void openGitGraph(activeWorktreeId, undefined, undefined, hostId)}
            >
              <GitGraph />
              {t('editorPreview.commit.gitLog', 'Git 日志')}
            </DropdownMenuItem>
          )}
          {toolItem('patch', FileDiff)}
          <DropdownMenuSub>
            <DropdownMenuSubTrigger data-uncommitted-menu="">
              <Archive />
              {t('components.workspaceGit.changes', 'Uncommitted changes')}
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent className="w-52">
              {toolItem('stash', Archive)}
              {toolItem('unstash', History)}
              {local && <DropdownMenuSeparator />}
              <DropdownMenuItem
                disabled={busy || !model.hasUncommittedEntries}
                onSelect={() => void model.handleStageAllPrimary()}
              >
                <Plus />
                {t('components.sourceControlGitMenu.stageAll', '暂存所有更改')}
              </DropdownMenuItem>
              <DropdownMenuItem
                disabled={busy || !stagedPaths.length}
                onSelect={() => void model.handleUnstagePaths(stagedPaths)}
              >
                <Undo2 />
                {t('components.sourceControlGitMenu.unstageAll', '取消暂存所有更改')}
              </DropdownMenuItem>
              <DropdownMenuItem
                disabled={busy || !unstaged.length}
                onSelect={() => model.requestDiscardAllInArea('unstaged')}
              >
                <Undo2 />
                {t('components.workspaceGit.rollback', 'Roll back unstaged changes…')}
              </DropdownMenuItem>
            </DropdownMenuSubContent>
          </DropdownMenuSub>
          <ChangedFilesSubmenu model={model} commit={commit} />
          <DropdownMenuSeparator />
          {model.hostedReview && (
            <DropdownMenuItem onSelect={model.openHostedReviewInChecks}>
              <GitPullRequest />
              {t('components.sourceControlGitMenu.openReview', 'Open linked review')}
            </DropdownMenuItem>
          )}
          {toolItem('remotes', Network)}
          {hostId && (
            <DropdownMenuItem
              onSelect={() =>
                void launchAddProjectMenuAction({
                  action: 'clone',
                  hostId,
                  onOpenEntryRequest: (entryRequest) =>
                    appStoreActions.openModal('add-repo', { entryRequest })
                })
              }
            >
              <Download />
              {t('auto.components.sidebar.AddProjectMenu.cloneFromUrl', 'Clone from URL…')}
            </DropdownMenuItem>
          )}
          <DropdownMenuItem
            onSelect={() => {
              appStoreActions.showSourceControl()
            }}
          >
            <ListTree />
            {t('components.leftCommitSidebar.sourceControl', 'Source Control')}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </span>
  )
  return (
    <>
      <LeftSidebarModeSwitch />
      <SourceControlBranchPicker
        model={model}
        quick={quick}
        showCopyBranch
        anchor={menu}
        open={!!picker}
        onOpenChange={(open) => setPicker(open ? 'branches' : null)}
      />
      {tool && local && (
        <WorkspaceGitDialog
          key={`${activeWorktreeId}:${tool}`}
          model={model}
          tool={tool}
          onClose={() => setTool(null)}
        />
      )}
      {model.pendingDiscard && (
        <SourceControlDiscardDialog
          pendingDiscard={model.pendingDiscard}
          onCancel={model.cancelPendingDiscard}
          onConfirm={model.confirmPendingDiscard}
        />
      )}
    </>
  )
}
