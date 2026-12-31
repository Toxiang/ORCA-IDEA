import type { Translate } from '@/i18n/use-translate'
import type { DropdownActionInputs } from '../../../../../../shared/source-control/dropdown/source-control-dropdown-item-types'
import { resolveDropdownItems } from '../panel/source-control-dropdown-items'
import { resolveGitMenuItems } from '../panel/source-control-git-menu-items'

export type SourceControlDropdownSources = Pick<
  DropdownActionInputs,
  | 'conflictOperation'
  | 'upstreamStatus'
  | 'prState'
  | 'hostedReviewCreation'
  | 'inFlightRemoteOpKind'
  | 'rebaseBaseRef'
  | 'rebaseBehindCount'
  | 'rebaseBlockedByDirtyTree'
  | 'suppressPullAfterRebase'
  | 'divergedTwinsNextStep'
  | 'primaryActionKind'
  | 'primaryRequiresForceWithLease'
> & {
  stagedCount: number
  hasUnstagedChanges: boolean
  hasStageableChanges: boolean
  hasPartiallyStagedChanges: boolean
  hasCommitMessage: boolean
  unresolvedConflictCount: number
  isCommitting: boolean
  isRemoteOperationActive: boolean
  isAbortingOperation: boolean
  isPRStateLoading: boolean
  branchCommitsAhead: number | undefined
  hasCurrentBranch: boolean
  canPushLinkedReviewWithoutUpstream: boolean
  isPullRequestOperationActive: boolean
  rebaseContinueReady: boolean
}

export function buildSourceControlDropdowns(
  sources: SourceControlDropdownSources,
  t: Translate
): {
  dropdownItems: ReturnType<typeof resolveDropdownItems>
  gitMenuItems: ReturnType<typeof resolveGitMenuItems>
} {
  const inputs: DropdownActionInputs = {
    stagedCount: sources.stagedCount,
    hasUnstagedChanges: sources.hasUnstagedChanges,
    hasStageableChanges: sources.hasStageableChanges,
    hasPartiallyStagedChanges: sources.hasPartiallyStagedChanges,
    hasMessage: sources.hasCommitMessage,
    hasUnresolvedConflicts: sources.unresolvedConflictCount > 0,
    isCommitting: sources.isCommitting,
    isRemoteOperationActive: sources.isRemoteOperationActive || sources.isAbortingOperation,
    conflictOperation: sources.conflictOperation,
    upstreamStatus: sources.upstreamStatus,
    prState: sources.prState,
    isPRStateLoading: sources.isPRStateLoading,
    inFlightRemoteOpKind: sources.inFlightRemoteOpKind,
    hostedReviewCreation: sources.hostedReviewCreation,
    isPullRequestOperationActive: sources.isPullRequestOperationActive,
    branchCommitsAhead: sources.branchCommitsAhead,
    hasCurrentBranch: sources.hasCurrentBranch,
    canPushLinkedReviewWithoutUpstream: sources.canPushLinkedReviewWithoutUpstream,
    rebaseBaseRef: sources.rebaseBaseRef,
    rebaseBehindCount: sources.rebaseBehindCount,
    rebaseBlockedByDirtyTree: sources.rebaseBlockedByDirtyTree,
    rebaseContinueReady: sources.rebaseContinueReady,
    suppressPullAfterRebase: sources.suppressPullAfterRebase,
    divergedTwinsNextStep: sources.divergedTwinsNextStep,
    primaryActionKind: sources.primaryActionKind,
    primaryRequiresForceWithLease: sources.primaryRequiresForceWithLease
  }
  return {
    dropdownItems: resolveDropdownItems(inputs, t),
    gitMenuItems: resolveGitMenuItems(inputs, t)
  }
}
