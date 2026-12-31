import { useCallback } from 'react'
import { toast } from 'sonner'
import { useTranslate } from '@/i18n/use-translate'
import { readIpcErrorDetail } from '@/runtime/errors/ipc-error'
import {
  openGitCompareDialog,
  openGitConfirmDialog,
  openGitPromptDialog,
  openGitPullDialog,
  openGitPushDialog,
  openGitRemotesDialog
} from '@/lib/source-control/ide/git-ide-dialog-store'
import type { GitHistoryItemRef } from '../../../../../shared/git/history/git-history-types'
import type { GitIdeContext } from '../../../../../shared/git/ide-sync/git-ide-sync-types'
import type { GitGraphRefAction } from './git-graph-branch-tree'

export function useGitIdeGraphActions({
  worktreeId,
  worktreePath,
  context,
  reloadContext,
  onRefresh
}: {
  worktreeId: string
  worktreePath: string | null
  context: GitIdeContext | null
  reloadContext: () => void
  onRefresh: () => void
}) {
  const t = useTranslate()
  const refreshAll = useCallback(() => {
    reloadContext()
    onRefresh()
  }, [reloadContext, onRefresh])
  const guard = useCallback(
    async (work: () => Promise<void>, success?: string): Promise<void> => {
      try {
        await work()
        if (success) {
          toast.success(success)
        }
      } catch (cause) {
        toast.error(readIpcErrorDetail(cause) ?? String(cause))
      } finally {
        refreshAll()
      }
    },
    [refreshAll]
  )
  const onManageRemotes = (): void => {
    if (!worktreePath) {
      return
    }
    openGitRemotesDialog({ worktreeId, worktreePath, refresh: refreshAll })
  }
  const onRemoteAction = (action: 'fetch' | 'edit' | 'remove', remote: string): void => {
    if (!worktreePath) {
      return
    }
    if (action === 'fetch') {
      void guard(
        async () => {
          await window.api.git.ideRemoteMutation({
            worktreeId,
            worktreePath,
            action: 'fetch',
            name: remote
          })
        },
        t('gitIde.graph.fetched', 'Fetched {{remote}}', { remote })
      )
      return
    }
    openGitRemotesDialog({
      worktreeId,
      worktreePath,
      focusRemote: remote,
      focusAction: action,
      refresh: refreshAll
    })
  }
  const onBranchAction = (action: GitGraphRefAction, ref: GitHistoryItemRef): void => {
    if (!worktreePath) {
      return
    }
    if (action === 'copy') {
      void window.api.ui.writeClipboardText(ref.name || ref.id)
      return
    }
    const localName = ref.id.startsWith('refs/heads/') ? ref.id.slice('refs/heads/'.length) : null
    const remoteRest = ref.id.startsWith('refs/remotes/')
      ? ref.id.slice('refs/remotes/'.length)
      : null
    const remoteSlash = remoteRest?.indexOf('/') ?? -1
    const remote = remoteRest && remoteSlash > 0 ? remoteRest.slice(0, remoteSlash) : null
    const remoteBranch = remoteRest && remoteSlash > 0 ? remoteRest.slice(remoteSlash + 1) : null
    const branchOp = (
      args: Omit<Parameters<typeof window.api.git.ideBranchOp>[0], 'worktreePath' | 'worktreeId'>
    ) => window.api.git.ideBranchOp({ ...args, worktreeId, worktreePath })
    switch (action) {
      case 'checkout':
        if (localName) {
          void guard(
            () => branchOp({ action: 'checkout', name: localName }).then(() => undefined),
            t('gitIde.graph.checkedOut', 'Checked out {{branch}}', { branch: localName })
          )
        }
        return
      case 'checkout-track':
        if (remote && remoteBranch) {
          void guard(
            () =>
              branchOp({
                action: 'checkout-track',
                remote,
                branch: remoteBranch
              }).then(() => undefined),
            t('gitIde.graph.checkedOutTracking', 'Checked out {{branch}} tracking {{remote}}', {
              branch: remoteBranch,
              remote
            })
          )
        }
        return
      case 'create-branch':
        openGitPromptDialog({
          worktreeId,
          worktreePath,
          prompt: 'create-branch',
          startRef: ref.id,
          title: t('gitIde.graph.createBranchTitle', 'New branch from {{ref}}', {
            ref: ref.name
          }),
          label: t('gitIde.branchName', 'Branch name'),
          confirmLabel: t('gitIde.graph.createBranch', 'Create branch'),
          refresh: refreshAll
        })
        return
      case 'create-worktree':
        toast.message(
          t(
            'gitIde.graph.worktreeUnavailable',
            'Create a worktree from the workspace menu for this branch.'
          )
        )
        return
      case 'compare':
        openGitCompareDialog({
          worktreeId,
          worktreePath,
          ref: ref.id,
          label: ref.name
        })
        return
      case 'merge':
      case 'rebase':
        openGitConfirmDialog({
          worktreeId,
          worktreePath,
          title:
            action === 'merge'
              ? t('gitIde.graph.mergeTitle', 'Merge {{ref}} into current branch', {
                  ref: ref.name
                })
              : t('gitIde.graph.rebaseTitle', 'Rebase current branch onto {{ref}}', {
                  ref: ref.name
                }),
          message:
            action === 'merge'
              ? t(
                  'gitIde.graph.mergeMessage',
                  'The working tree must be clean. Git will merge {{ref}} into {{current}}.',
                  { ref: ref.name, current: context?.currentBranch ?? 'HEAD' }
                )
              : t(
                  'gitIde.graph.rebaseMessage',
                  'The working tree must be clean. Git will rebase {{current}} onto {{ref}}.',
                  { ref: ref.name, current: context?.currentBranch ?? 'HEAD' }
                ),
          confirmLabel:
            action === 'merge'
              ? t('gitIde.graph.mergeAction', 'Merge')
              : t('gitIde.graph.rebaseAction', 'Rebase'),
          run: () => branchOp({ action, ref: ref.id }).then(() => undefined),
          refresh: refreshAll
        })
        return
      case 'pull':
        if (remote && remoteBranch) {
          openGitPullDialog({
            worktreeId,
            worktreePath,
            remote,
            sourceBranch: remoteBranch,
            refresh: refreshAll
          })
        }
        return
      case 'push':
        if (localName) {
          openGitPushDialog({
            worktreeId,
            worktreePath,
            localBranch: localName,
            refresh: refreshAll
          })
        }
        return
      case 'delete-remote':
        if (remote && remoteBranch) {
          const remoteInfo = context?.remoteBranches.find((entry) => entry.ref === ref.id)
          const shortOid = (remoteInfo?.oid ?? ref.revision ?? '').slice(0, 10)
          openGitConfirmDialog({
            worktreeId,
            worktreePath,
            title: t('gitIde.graph.deleteRemoteTitle', 'Delete remote branch {{ref}}', {
              ref: `${remote}/${remoteBranch}`
            }),
            message: t(
              'gitIde.graph.deleteRemoteMessage',
              'Delete the branch {{branch}} on remote {{remote}}? This deletes the server branch at {{sha}}. It is separate from removing the local remote configuration.',
              { branch: remoteBranch, remote, sha: shortOid || '?' }
            ),
            confirmLabel: t('gitIde.graph.deleteRemoteAction', 'Delete remote branch'),
            destructive: true,
            run: () =>
              branchOp({
                action: 'delete-remote',
                remote,
                branch: remoteBranch,
                expectedOid: remoteInfo?.oid
              }).then(() => undefined),
            refresh: refreshAll
          })
        }
        return
      case 'delete-local':
        if (localName) {
          openGitConfirmDialog({
            worktreeId,
            worktreePath,
            title: t('gitIde.graph.deleteLocalTitle', 'Delete local branch {{branch}}', {
              branch: localName
            }),
            message: t(
              'gitIde.graph.deleteLocalMessage',
              'Delete the local branch {{branch}}? Unmerged commits will not be removed.',
              { branch: localName }
            ),
            confirmLabel: t('gitIde.graph.deleteLocalAction', 'Delete local branch'),
            destructive: true,
            run: () => branchOp({ action: 'delete-local', name: localName }).then(() => undefined),
            refresh: refreshAll
          })
        }
        return
      case 'rename':
        if (localName) {
          openGitPromptDialog({
            worktreeId,
            worktreePath,
            prompt: 'rename-branch',
            oldName: localName,
            title: t('gitIde.graph.renameTitle', 'Rename branch {{branch}}', {
              branch: localName
            }),
            label: t('gitIde.branchName', 'Branch name'),
            initialValue: localName,
            confirmLabel: t('gitIde.graph.renameAction', 'Rename'),
            refresh: refreshAll
          })
        }
        return
      case 'push-tag': {
        const tag = ref.id.startsWith('refs/tags/') ? ref.id.slice('refs/tags/'.length) : ref.name
        const targetRemote =
          context?.remotes.find((entry) => entry.name === 'origin')?.name ??
          context?.remotes[0]?.name
        if (targetRemote) {
          openGitConfirmDialog({
            worktreeId,
            worktreePath,
            title: t('gitIde.graph.pushTagTitle', 'Push tag {{tag}}', { tag }),
            message: t('gitIde.graph.pushTagMessage', 'Push tag {{tag}} to {{remote}}?', {
              tag,
              remote: targetRemote
            }),
            confirmLabel: t('gitIde.graph.pushTagAction', 'Push tag'),
            run: () =>
              branchOp({ action: 'push-tag', remote: targetRemote, branch: tag }).then(
                () => undefined
              ),
            refresh: refreshAll
          })
        }
      }
    }
  }
  return { onManageRemotes, onRemoteAction, onBranchAction, refreshAll, guard }
}
