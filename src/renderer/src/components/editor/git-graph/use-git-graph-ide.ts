import { useGitIdeContext } from './use-git-ide-context'
import { useGitIdeGraphActions } from './use-git-ide-graph'
import type { gitGraphScope } from '@/lib/source-control/graph/git-graph-tab'

export function useGitGraphIde({
  worktreeId,
  worktreePath,
  localSupported,
  onRefresh
}: {
  worktreeId: string
  worktreePath: string | null
  localSupported: boolean
  onRefresh: () => void
}) {
  const contextState = useGitIdeContext(worktreeId, worktreePath, localSupported)
  const actions = useGitIdeGraphActions({
    worktreeId,
    worktreePath,
    context: contextState.context,
    reloadContext: contextState.reload,
    onRefresh
  })
  const treeProps = {
    remotes: contextState.context?.remotes,
    currentBranchName: contextState.context?.currentBranch,
    ...(localSupported
      ? {
          onManageRemotes: actions.onManageRemotes,
          onRemoteAction: actions.onRemoteAction,
          onBranchAction: actions.onBranchAction
        }
      : {})
  }
  return {
    ...contextState,
    treeProps,
    refreshAll: () => {
      contextState.reload()
      onRefresh()
    }
  }
}

export function useGitGraphIdeForScope(
  worktreeId: string,
  scope: ReturnType<typeof gitGraphScope>,
  onRefresh: () => void
) {
  return useGitGraphIde({
    worktreeId,
    worktreePath: scope?.worktree.path ?? null,
    localSupported: scope?.target.kind === 'local' && !scope.connectionId,
    onRefresh
  })
}
