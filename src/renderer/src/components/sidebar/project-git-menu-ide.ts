import type { ElementType } from 'react'
import type { Translate } from '@/i18n/use-translate'
import {
  openGitPullDialog,
  openGitPushDialog,
  openGitRemotesDialog
} from '@/lib/source-control/ide/git-ide-dialog-store'

type RemoteItem = {
  label?: string
  disabled?: boolean
  title?: string
  status?: string
}

type ProjectGitModel = {
  gitMenuItems: readonly (RemoteItem & { kind: string })[]
  worktreePath: string | null
  branchName: string
  refreshActiveGitStatusAfterMutation: () => unknown
  handleActionInvoke: (kind: 'fetch') => void
}

function buildProjectRemoteAction({
  kind,
  icon,
  busy,
  local,
  activeWorktreeId,
  model,
  t
}: {
  kind: 'push' | 'pull' | 'fetch'
  icon: ElementType
  busy: boolean
  local: boolean
  activeWorktreeId: string | null
  model: ProjectGitModel
  t: Translate
}) {
  const item = model.gitMenuItems.find((entry) => entry.kind === kind)
  const worktreePath = model.worktreePath
  const refresh = () => {
    void model.refreshActiveGitStatusAfterMutation()
  }
  if (kind === 'fetch') {
    return {
      label: item?.label ?? kind,
      icon,
      disabled: busy || !item || item.disabled,
      kind,
      title: item?.title,
      status: item?.status,
      invoke: () => model.handleActionInvoke('fetch')
    }
  }
  const needsDialog = kind === 'push' || kind === 'pull'
  const dialogUnsupported = needsDialog && (!local || !activeWorktreeId || !worktreePath)
  return {
    label: item?.label ?? kind,
    icon,
    disabled: busy || !item || item.disabled || dialogUnsupported,
    kind,
    title: dialogUnsupported
      ? t(
          'gitIde.localOnlyHint',
          'These dialogs are available for local desktop Git repositories only.'
        )
      : item?.title,
    status: item?.status,
    invoke: () => {
      if (!activeWorktreeId || !worktreePath) {
        return
      }
      if (kind === 'push') {
        openGitPushDialog({
          worktreeId: activeWorktreeId,
          worktreePath,
          localBranch: model.branchName || undefined,
          refresh
        })
      } else if (kind === 'pull') {
        openGitPullDialog({ worktreeId: activeWorktreeId, worktreePath, refresh })
      }
    }
  }
}

export function buildProjectRemoteActions({
  model,
  busy,
  local,
  activeWorktreeId,
  icons,
  t
}: {
  model: ProjectGitModel
  busy: boolean
  local: boolean
  activeWorktreeId: string | null
  icons: { push: ElementType; pull: ElementType; fetch: ElementType }
  t: Translate
}) {
  const common = { busy, local, activeWorktreeId, model, t }
  return {
    push: buildProjectRemoteAction({ ...common, kind: 'push', icon: icons.push }),
    pull: buildProjectRemoteAction({ ...common, kind: 'pull', icon: icons.pull }),
    fetch: buildProjectRemoteAction({ ...common, kind: 'fetch', icon: icons.fetch })
  }
}

export function openProjectUpdatePull({
  activeWorktreeId,
  worktreePath,
  refresh
}: {
  activeWorktreeId: string | null
  worktreePath: string | null
  refresh: () => void
}): void {
  if (activeWorktreeId && worktreePath) {
    openGitPullDialog({ worktreeId: activeWorktreeId, worktreePath, mode: 'update', refresh })
  }
}

export function openProjectRemotes({
  activeWorktreeId,
  worktreePath,
  refresh
}: {
  activeWorktreeId: string | null
  worktreePath: string | null
  refresh: () => void
}): boolean {
  if (!activeWorktreeId || !worktreePath) {
    return false
  }
  openGitRemotesDialog({ worktreeId: activeWorktreeId, worktreePath, refresh })
  return true
}
