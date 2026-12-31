import { useRef, useState, type ReactNode, type Ref } from 'react'
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  GitBranch,
  ListMinus,
  ListPlus,
  RefreshCw
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { useTranslate } from '@/i18n/use-translate'
import type { GitUpstreamStatus } from '../../../../../../shared/git/status/git-status-types'
import {
  getUnstageAllPaths,
  isStageableStatusEntry
} from '../../../../../../shared/source-control/listing/source-control-discard-all-sequence'
import {
  resolveGitMenuBranchSummary,
  resolveGitMenuDisplayItems
} from './source-control-git-menu-items'
import type { SourceControlPanelModel } from './use-panel-model'
import {
  isGitDialogOnlyKind,
  isLocalGitDialogSupported
} from '@/lib/source-control/ide/git-ide-dialog-store'

function stripRoutingFields(status: GitUpstreamStatus): GitUpstreamStatus {
  const {
    trackingTarget: _trackingTarget,
    pullTarget: _pullTarget,
    pushTarget: _pushTarget,
    pushStatus: _pushStatus,
    ...rest
  } = status
  return rest
}

type ProjectGitActions = {
  commitItem: ReactNode
  navigationItems: ReactNode
  repositoryItems: ReactNode
  onCloseAutoFocus: (event: Event) => void
}

export function SourceControlGitMenu({
  model,
  project,
  triggerRef
}: {
  model: SourceControlPanelModel
  project?: ProjectGitActions
  triggerRef?: Ref<HTMLButtonElement>
}) {
  const t = useTranslate()
  const {
    activeConnectionId,
    activeRepoTarget,
    activeWorktree,
    activeWorktreeId,
    branchName,
    bulkStagePaths,
    bulkUnstagePaths,
    gitIdentityDisplay,
    gitMenuItems,
    grouped,
    handleActionInvoke,
    handleBulkStage,
    handleBulkUnstage,
    handleStageAllPrimary,
    handleUnstagePaths,
    isAbortingOperation,
    isCommitting,
    isCreatePrIntentInFlight,
    isCreatingPr,
    isExecutingBulk,
    isRemoteOperationActive,
    fetchUpstreamStatus,
    isFolder,
    prGenerating,
    remoteStatusForActions,
    repositoryHuge,
    worktreePath
  } = model
  const [routingState, setRoutingState] = useState<{
    key: string
    status: GitUpstreamStatus | null
    loading: boolean
    failed: boolean
  }>({ key: '', status: null, loading: false, failed: false })
  const routingRequestRef = useRef(0)
  const pushTarget = activeWorktree?.pushTarget
  const routingKey = JSON.stringify([
    activeWorktreeId,
    worktreePath,
    pushTarget?.remoteName,
    pushTarget?.branchName,
    pushTarget?.remoteUrl,
    pushTarget?.remoteCreated,
    pushTarget?.localBranchName
  ])
  const routing =
    routingState.key === routingKey
      ? routingState
      : { key: routingKey, status: null, loading: false, failed: false }
  const handleOpenChange = (open: boolean): void => {
    const request = ++routingRequestRef.current
    if (!open) {
      setRoutingState((current) =>
        current.key === routingKey && current.loading ? { ...current, loading: false } : current
      )
      return
    }
    if (!activeWorktreeId || !worktreePath || isFolder || !fetchUpstreamStatus) {
      return
    }
    setRoutingState((current) => ({
      key: routingKey,
      status: current.key === routingKey ? current.status : null,
      loading: true,
      failed: false
    }))
    void fetchUpstreamStatus(
      activeWorktreeId,
      worktreePath,
      activeConnectionId ?? undefined,
      pushTarget,
      {
        runtimeTarget: activeRepoTarget,
        includeBranchRouting: true
      }
    )
      .then((status) => {
        if (request !== routingRequestRef.current) {
          return
        }
        setRoutingState({
          key: routingKey,
          status,
          loading: false,
          failed: status === null
        })
      })
      .catch(() => {
        if (request !== routingRequestRef.current) {
          return
        }
        setRoutingState({ key: routingKey, status: null, loading: false, failed: true })
      })
  }
  const downstreamStatus = routing.status
    ? routing.status
    : routing.failed && remoteStatusForActions
      ? stripRoutingFields(remoteStatusForActions)
      : remoteStatusForActions
  const summary = resolveGitMenuBranchSummary({
    branchName,
    gitIdentityDisplay,
    upstreamStatus: downstreamStatus,
    pushTarget,
    routingLoading: routing.loading
  })
  const branchLabel =
    summary.branchName ?? t('components.sourceControlGitMenu.noBranch', '当前不在分支上')
  const trackingLabel =
    summary.tracking.state === 'loading'
      ? t('components.sourceControlGitMenu.checkingUpstream', '检查上游状态…')
      : summary.tracking.state === 'known' && summary.tracking.name
        ? t('components.sourceControlGitMenu.tracking', '跟踪 {{branch}}', {
            branch: summary.tracking.name
          })
        : summary.tracking.state === 'unset'
          ? t('components.sourceControlGitMenu.noUpstream', '未设置上游分支')
          : t('components.sourceControlGitMenu.trackingUnknown', '跟踪分支未知')
  const pullTargetLabel =
    summary.pullTarget.state === 'loading'
      ? t('components.sourceControlGitMenu.pullTargetLoading', '拉取目标：检查中…')
      : summary.pullTarget.state === 'known' && summary.pullTarget.name
        ? t('components.sourceControlGitMenu.pullTarget', '拉取目标：{{target}}', {
            target: summary.pullTarget.name
          })
        : summary.pullTarget.state === 'unset'
          ? t('components.sourceControlGitMenu.pullTargetUnset', '拉取目标：未设置')
          : t('components.sourceControlGitMenu.pullTargetUnknown', '拉取目标：未知')
  const pushTargetLabel =
    summary.pushTarget.state === 'loading'
      ? t('components.sourceControlGitMenu.pushTargetLoading', '推送目标：检查中…')
      : summary.pushTarget.state === 'known' && summary.pushTarget.name
        ? t('components.sourceControlGitMenu.pushTarget', '推送目标：{{target}}', {
            target: summary.pushTarget.name
          })
        : summary.pushTarget.state === 'unset'
          ? t('components.sourceControlGitMenu.pushTargetUnset', '推送目标：未设置')
          : t('components.sourceControlGitMenu.pushTargetUnknown', '推送目标：未知')
  const busy =
    !activeRepoTarget ||
    isAbortingOperation ||
    isCommitting ||
    isExecutingBulk ||
    isRemoteOperationActive ||
    prGenerating ||
    isCreatingPr ||
    isCreatePrIntentInFlight
  const localDialogSupported = isLocalGitDialogSupported(model)
  const localOnlyHint = t(
    'gitIde.localOnlyHint',
    'These dialogs are available for local desktop Git repositories only.'
  )
  const canStageAll =
    grouped.unstaged.some(isStageableStatusEntry) ||
    grouped.untracked.some(isStageableStatusEntry) ||
    repositoryHuge !== undefined
  const unstageAllPaths = getUnstageAllPaths(grouped.staged)
  const hasStageSelection = bulkStagePaths.length > 0
  const hasUnstageSelection = bulkUnstagePaths.length > 0
  const displayGitMenuItems = resolveGitMenuDisplayItems(
    gitMenuItems,
    routing.loading ? 'loading' : routing.failed || !routing.status ? 'unavailable' : 'ready',
    t
  )

  return (
    <DropdownMenu onOpenChange={handleOpenChange}>
      <DropdownMenuTrigger asChild>
        <Button
          ref={triggerRef}
          type="button"
          variant="ghost-muted"
          size={project ? 'strip-pill' : 'xs-compact'}
          className={project ? 'min-w-0 max-w-full' : 'shrink-0'}
          title={project ? branchLabel : undefined}
          data-testid="source-control-git-menu-trigger"
          aria-label={t('components.sourceControlGitMenu.triggerLabel', 'Git 操作：{{branch}}', {
            branch: branchLabel
          })}
        >
          <GitBranch className="size-3" aria-hidden="true" />
          {project ? (
            <span className="truncate">{branchLabel}</span>
          ) : (
            t('components.sourceControlGitMenu.trigger', 'Git')
          )}
          <ChevronDown className="size-3" aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align={project ? 'start' : 'end'}
        className="w-64 max-w-[calc(100vw-1rem)]"
        data-source-control-git-menu=""
        onCloseAutoFocus={project?.onCloseAutoFocus}
      >
        <div className="flex min-w-0 flex-col gap-0.5 px-2 py-1">
          <span className="flex min-w-0 items-center gap-1.5 text-xs font-medium">
            <GitBranch className="size-3 shrink-0" aria-hidden="true" />
            <span
              className="truncate"
              title={branchLabel}
              data-testid="source-control-git-menu-branch"
            >
              {branchLabel}
            </span>
          </span>
          <span
            className="truncate text-2xs font-normal text-muted-foreground"
            title={trackingLabel}
            data-testid="source-control-git-menu-tracking"
          >
            {trackingLabel}
          </span>
          <span
            className="truncate text-2xs font-normal text-muted-foreground"
            title={pullTargetLabel}
            data-testid="source-control-git-menu-pull-target"
          >
            {pullTargetLabel}
          </span>
          <span
            className="truncate text-2xs font-normal text-muted-foreground"
            title={pushTargetLabel}
            data-testid="source-control-git-menu-push-target"
          >
            {pushTargetLabel}
          </span>
        </div>
        <DropdownMenuSeparator />
        {project?.commitItem}
        {displayGitMenuItems.map((entry) => {
          const Icon =
            entry.kind === 'fetch'
              ? RefreshCw
              : entry.kind === 'pull'
                ? ArrowDown
                : entry.kind === 'push'
                  ? ArrowUp
                  : null
          return (
            <DropdownMenuItem
              key={entry.kind}
              data-git-menu-action={entry.kind}
              title={
                isGitDialogOnlyKind(entry.kind) && !localDialogSupported
                  ? localOnlyHint
                  : entry.title
              }
              disabled={
                entry.disabled || busy || (isGitDialogOnlyKind(entry.kind) && !localDialogSupported)
              }
              onSelect={() => handleActionInvoke(entry.kind)}
            >
              {Icon ? <Icon className="size-4" aria-hidden="true" /> : null}
              <span className="truncate">{entry.label}</span>
              {entry.status ? (
                <span className="ml-auto shrink-0 truncate text-2xs text-muted-foreground">
                  {entry.status}
                </span>
              ) : null}
            </DropdownMenuItem>
          )
        })}
        {project?.navigationItems}
        <DropdownMenuSeparator />
        <div className="px-2 py-1 text-2xs font-medium text-muted-foreground">
          {t('components.sourceControlGitMenu.changes', '更改')}
        </div>
        <DropdownMenuItem
          data-git-menu-action="stage_all"
          title={t('components.sourceControlGitMenu.stageAllHint', '暂存所有未暂存的更改')}
          disabled={busy || !canStageAll}
          onSelect={() => void handleStageAllPrimary()}
        >
          <ListPlus className="size-4" aria-hidden="true" />
          <span className="truncate">
            {t('components.sourceControlGitMenu.stageAll', '暂存所有更改')}
          </span>
        </DropdownMenuItem>
        {!project && (
          <>
            <DropdownMenuItem
              data-git-menu-action="stage_selected"
              title={t(
                'components.sourceControlGitMenu.stageSelectedHint',
                '仅暂存更改列表中选中的文件'
              )}
              disabled={busy || !hasStageSelection}
              onSelect={() => void handleBulkStage()}
            >
              <ListPlus className="size-4" aria-hidden="true" />
              <span className="truncate">
                {t('components.sourceControlGitMenu.stageSelected', '暂存所选更改')}
              </span>
              {hasStageSelection ? (
                <span className="ml-auto shrink-0 text-2xs tabular-nums text-muted-foreground">
                  {bulkStagePaths.length}
                </span>
              ) : null}
            </DropdownMenuItem>
            <DropdownMenuItem
              data-git-menu-action="unstage_selected"
              title={t(
                'components.sourceControlGitMenu.unstageSelectedHint',
                '仅取消暂存更改列表中选中的文件'
              )}
              disabled={busy || !hasUnstageSelection}
              onSelect={() => void handleBulkUnstage()}
            >
              <ListMinus className="size-4" aria-hidden="true" />
              <span className="truncate">
                {t('components.sourceControlGitMenu.unstageSelected', '取消暂存所选更改')}
              </span>
              {hasUnstageSelection ? (
                <span className="ml-auto shrink-0 text-2xs tabular-nums text-muted-foreground">
                  {bulkUnstagePaths.length}
                </span>
              ) : null}
            </DropdownMenuItem>
          </>
        )}
        <DropdownMenuItem
          data-git-menu-action="unstage_all"
          title={t('components.sourceControlGitMenu.unstageAllHint', '取消暂存所有已暂存更改')}
          disabled={busy || unstageAllPaths.length === 0}
          onSelect={() => void handleUnstagePaths(unstageAllPaths)}
        >
          <ListMinus className="size-4" aria-hidden="true" />
          <span className="truncate">
            {t('components.sourceControlGitMenu.unstageAll', '取消暂存所有更改')}
          </span>
        </DropdownMenuItem>
        {project?.repositoryItems}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
