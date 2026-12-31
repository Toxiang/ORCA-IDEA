import { create } from 'zustand'
import { useAppStore } from '@/store'
import { refreshGitStatusForWorktree } from '@/components/right-sidebar/source-control/sync/git-status-refresh'
import type { GitPullStrategy } from '../../../../../shared/git/ide-sync/git-ide-sync-types'

export type GitIdeDialogRequest =
  | {
      kind: 'push'
      worktreeId: string
      worktreePath: string
      localBranch?: string
      remote?: string
      targetBranch?: string
      publish?: boolean
      justCommitted?: boolean
      forceIntent?: boolean
      note?: string
      afterSuccess?: () => void | Promise<void>
      refresh?: () => void
    }
  | {
      kind: 'pull'
      worktreeId: string
      worktreePath: string
      mode?: 'pull' | 'update'
      remote?: string
      sourceBranch?: string
      strategy?: GitPullStrategy
      refresh?: () => void
    }
  | {
      kind: 'remotes'
      worktreeId: string
      worktreePath: string
      focusRemote?: string
      focusAction?: 'edit' | 'remove'
      refresh?: () => void
    }
  | {
      kind: 'compare'
      worktreeId: string
      worktreePath: string
      ref: string
      label: string
    }
  | {
      kind: 'prompt'
      worktreeId: string
      worktreePath: string
      prompt: 'create-branch' | 'rename-branch' | 'new-remote'
      startRef?: string
      oldName?: string
      title: string
      description?: string
      label: string
      initialValue?: string
      confirmLabel: string
      refresh?: () => void
    }
  | {
      kind: 'confirm'
      worktreeId: string
      worktreePath: string
      title: string
      message: string
      confirmLabel: string
      destructive?: boolean
      run: () => Promise<void>
      refresh?: () => void
    }

type GitIdeDialogState = {
  dialog: GitIdeDialogRequest | null
  open: (dialog: GitIdeDialogRequest) => void
  close: () => void
}

export const useGitIdeDialogStore = create<GitIdeDialogState>((set) => ({
  dialog: null,
  open: (dialog) => set({ dialog }),
  close: () => set({ dialog: null })
}))

export function openGitPushDialog(
  request: Omit<Extract<GitIdeDialogRequest, { kind: 'push' }>, 'kind'>
): void {
  useGitIdeDialogStore.getState().open({ kind: 'push', ...request })
}

export function openGitPullDialog(
  request: Omit<Extract<GitIdeDialogRequest, { kind: 'pull' }>, 'kind'>
): void {
  useGitIdeDialogStore.getState().open({ kind: 'pull', ...request })
}

export function openGitRemotesDialog(
  request: Omit<Extract<GitIdeDialogRequest, { kind: 'remotes' }>, 'kind'>
): void {
  useGitIdeDialogStore.getState().open({ kind: 'remotes', ...request })
}

export function openGitCompareDialog(
  request: Omit<Extract<GitIdeDialogRequest, { kind: 'compare' }>, 'kind'>
): void {
  useGitIdeDialogStore.getState().open({ kind: 'compare', ...request })
}

export function openGitPromptDialog(
  request: Omit<Extract<GitIdeDialogRequest, { kind: 'prompt' }>, 'kind'>
): void {
  useGitIdeDialogStore.getState().open({ kind: 'prompt', ...request })
}

export function openGitConfirmDialog(
  request: Omit<Extract<GitIdeDialogRequest, { kind: 'confirm' }>, 'kind'>
): void {
  useGitIdeDialogStore.getState().open({ kind: 'confirm', ...request })
}

export function refreshLocalGitAfterMutation(
  worktreeId: string,
  worktreePath: string,
  refresh?: () => void
): void {
  const state = useAppStore.getState()
  if (state.activeWorktreeId === worktreeId) {
    void refreshGitStatusForWorktree({
      target: { kind: 'local' },
      ownerHostId: 'local',
      worktreeId,
      worktreePath,
      deps: state,
      request: { admissionTier: 'interactive' }
    }).catch(() => undefined)
  }
  refresh?.()
}

export function isLocalGitDialogSupported(model: {
  activeWorktreeId: string | null
  activeWorktree?: {
    path?: string | null
    hostId?: string | null
    taskFolderRoot?: string | null
  } | null
  activeRepo?: { connectionId?: string | null; kind?: string } | null
  activeRepoTarget?: { kind: string } | null
  isFolder?: boolean
}): boolean {
  return Boolean(
    model.activeWorktreeId &&
    model.activeWorktree?.path &&
    model.activeRepoTarget?.kind === 'local' &&
    !model.isFolder &&
    !model.activeWorktree?.taskFolderRoot &&
    !model.activeWorktree?.hostId?.match(/^(?!local$)/) &&
    !model.activeRepo?.connectionId
  )
}

const GIT_DIALOG_ONLY_KINDS = new Set([
  'push',
  'publish',
  'force_push',
  'pull',
  'fast_forward',
  'sync',
  'commit_push',
  'commit_sync'
])

export function isGitDialogOnlyKind(kind: string): boolean {
  return GIT_DIALOG_ONLY_KINDS.has(kind)
}

export function localGitIdeSyncContext(
  source: Parameters<typeof isLocalGitDialogSupported>[0] & {
    worktreePath: string | null
    branchName: string
    effectiveBaseRef?: string | null
  },
  refresh: () => void
) {
  return {
    worktreeId: source.activeWorktreeId,
    worktreePath: source.worktreePath,
    localBranch: source.branchName,
    supported: isLocalGitDialogSupported(source),
    mergeRequestTarget: source.effectiveBaseRef ?? null,
    refresh
  }
}
