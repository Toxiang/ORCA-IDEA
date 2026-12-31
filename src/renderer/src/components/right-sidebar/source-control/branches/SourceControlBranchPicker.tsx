import { useCallback } from 'react'
import type { SourceControlPanelModel } from '../panel/use-panel-model'
import { requireGitOwnerTarget } from '../sync/worktree-git-owner-target'
import { WorkspaceBranchPicker, type WorkspaceBranchPickerProps } from './WorkspaceBranchPicker'

export function SourceControlBranchPicker({
  model,
  ...popover
}: { model: SourceControlPanelModel } & Pick<
  WorkspaceBranchPickerProps,
  'trigger' | 'quick' | 'showCopyBranch' | 'anchor' | 'open' | 'onOpenChange' | 'onCloseAutoFocus'
>) {
  const {
    activeWorktree,
    activeWorktreeId,
    activeRepoTarget,
    activeRepo,
    branchName,
    recordBranchSwitchOutcome,
    refreshActiveGitStatusAfterMutation
  } = model
  const onLanded = useCallback(
    () => recordBranchSwitchOutcome(refreshActiveGitStatusAfterMutation),
    [recordBranchSwitchOutcome, refreshActiveGitStatusAfterMutation]
  )
  if (!activeWorktree || !activeWorktreeId || !activeRepo || !activeRepoTarget) {
    return null
  }
  return (
    <WorkspaceBranchPicker
      {...popover}
      worktreeId={activeWorktreeId}
      worktreePath={activeWorktree.path}
      hostId={model.scope?.executionHostId ?? activeWorktree.hostId ?? 'local'}
      repoId={activeRepo.id}
      target={requireGitOwnerTarget(activeRepoTarget)}
      branch={branchName}
      onLanded={onLanded}
    />
  )
}
