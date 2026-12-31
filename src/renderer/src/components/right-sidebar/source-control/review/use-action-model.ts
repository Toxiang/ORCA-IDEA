import { useMemo } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import { useUiLanguageRevision } from '@/i18n/use-ui-language-revision'
import type { GitBranchCompareSummary } from '../../../../../../shared/git/diff/git-diff-compare-types'
import { isStageableStatusEntry } from '../../../../../../shared/source-control/listing/source-control-discard-all-sequence'
import { buildSourceControlDropdowns } from './source-control-action-dropdowns'
import { buildCreatePrHeaderAction } from './source-control-create-pr-header-action'
import type { SourceControlRebaseModel } from '../panel/base-rebase-state'
import { resolveCommitAreaPrimaryAction } from './source-control-primary-action'
import { resolveVisibleCreatePrHeaderAction } from './create-pr-intent-state'
import type { SourceControlEntryGroups } from '../../../../../../shared/source-control/listing/source-control-section-order'

type PrimaryInput = Parameters<typeof resolveCommitAreaPrimaryAction>[0]
type HeaderInput = Parameters<typeof buildCreatePrHeaderAction>[0]
type DropdownInput = Pick<
  Parameters<typeof buildSourceControlDropdowns>[0],
  'conflictOperation' | 'divergedTwinsNextStep'
>

export function useSourceControlActionModel({
  grouped,
  hasCommitMessage,
  unresolvedConflictCount,
  isCommitting,
  isRemoteOperationActive,
  isAbortingOperation,
  remoteStatusForActions,
  hostedReviewStateForActions,
  isHostedReviewStateLoading,
  inFlightRemoteOpKind,
  isRemoteOperationInAnotherWorktree,
  hostedReviewCreation,
  branchSummary,
  branchName,
  canUseHostedReviewPushTarget,
  isCreatePrIntentInFlight,
  remoteStatus,
  hostedReviewState,
  hostedReviewCreationForHeader,
  isHostedReviewCreationLoading,
  prGenerating,
  isCreatingPr,
  hostedReviewReviewLabel,
  hasSuppressedGitHubPRState,
  conflictOperation,
  effectiveBaseRef,
  rebaseMenu,
  suppressPullAfterRebase,
  divergedTwinsNextStep
}: {
  grouped: SourceControlEntryGroups
  hasCommitMessage: boolean
  unresolvedConflictCount: number
  isCommitting: boolean
  isRemoteOperationActive: boolean
  isAbortingOperation: boolean
  remoteStatusForActions: PrimaryInput['upstreamStatus']
  hostedReviewStateForActions: PrimaryInput['prState']
  isHostedReviewStateLoading: boolean
  isRemoteOperationInAnotherWorktree: boolean
  inFlightRemoteOpKind: PrimaryInput['inFlightRemoteOpKind']
  hostedReviewCreation: PrimaryInput['hostedReviewCreation']
  branchSummary: GitBranchCompareSummary | null
  branchName: string
  canUseHostedReviewPushTarget: boolean
  isCreatePrIntentInFlight: boolean
  remoteStatus: HeaderInput['upstreamStatus']
  hostedReviewState: HeaderInput['prState']
  hostedReviewCreationForHeader: HeaderInput['hostedReviewCreation']
  isHostedReviewCreationLoading: boolean
  prGenerating: boolean
  isCreatingPr: boolean
  hostedReviewReviewLabel: string
  hasSuppressedGitHubPRState: boolean
  conflictOperation: DropdownInput['conflictOperation']
  effectiveBaseRef: string | null
  rebaseMenu: Pick<
    SourceControlRebaseModel,
    'rebaseBehindCount' | 'rebaseBlockedByDirtyTree' | 'rebaseContinueState'
  >
  suppressPullAfterRebase: boolean
  divergedTwinsNextStep: PrimaryInput['divergedTwinsNextStep']
}) {
  const t = useTranslate()
  const languageRevision = useUiLanguageRevision()
  const createReviewEligibility = hasSuppressedGitHubPRState ? null : hostedReviewCreation
  const createReviewHeaderEligibility = hasSuppressedGitHubPRState
    ? null
    : hostedReviewCreationForHeader
  const hasUnstagedChanges = grouped.unstaged.length > 0 || grouped.untracked.length > 0
  const hasStageableChanges = useMemo(
    () =>
      grouped.unstaged.some(isStageableStatusEntry) ||
      grouped.untracked.some(isStageableStatusEntry),
    [grouped.unstaged, grouped.untracked]
  )
  const hasPartiallyStagedChanges = useMemo(() => {
    if (grouped.staged.length === 0 || grouped.unstaged.length === 0) {
      return false
    }
    const unstagedPaths = new Set(grouped.unstaged.map((entry) => entry.path))
    return grouped.staged.some((entry) => unstagedPaths.has(entry.path))
  }, [grouped.staged, grouped.unstaged])

  const primaryAction = useMemo(
    () =>
      resolveCommitAreaPrimaryAction({
        stagedCount: grouped.staged.length,
        hasUnstagedChanges,
        hasStageableChanges,
        hasPartiallyStagedChanges,
        hasMessage: hasCommitMessage,
        hasUnresolvedConflicts: unresolvedConflictCount > 0,
        isCommitting,
        isRemoteOperationActive: isRemoteOperationActive || isAbortingOperation,
        upstreamStatus: remoteStatusForActions,
        prState: hostedReviewStateForActions,
        isPRStateLoading: isHostedReviewStateLoading,
        inFlightRemoteOpKind,
        isRemoteOperationInAnotherWorktree,
        hostedReviewCreation: createReviewEligibility,
        branchCommitsAhead:
          branchSummary?.status === 'ready' ? (branchSummary.commitsAhead ?? 0) : undefined,
        hasCurrentBranch: Boolean(branchName),
        canPushLinkedReviewWithoutUpstream: canUseHostedReviewPushTarget,
        isPrIntentInFlight: isCreatePrIntentInFlight,
        suppressPullAfterRebase,
        divergedTwinsNextStep
      }),
    [
      suppressPullAfterRebase,
      divergedTwinsNextStep,
      hasCommitMessage,
      grouped.staged.length,
      hasStageableChanges,
      hasUnstagedChanges,
      hasPartiallyStagedChanges,
      isCommitting,
      isAbortingOperation,
      isRemoteOperationActive,
      inFlightRemoteOpKind,
      isRemoteOperationInAnotherWorktree,
      createReviewEligibility,
      isHostedReviewStateLoading,
      hostedReviewStateForActions,
      canUseHostedReviewPushTarget,
      isCreatePrIntentInFlight,
      branchSummary?.commitsAhead,
      branchSummary?.status,
      branchName,
      remoteStatusForActions,
      unresolvedConflictCount
    ]
  )

  const createPrHeaderAction = useMemo(() => {
    return buildCreatePrHeaderAction(
      {
        stagedCount: grouped.staged.length,
        hasUnstagedChanges,
        hasStageableChanges,
        hasPartiallyStagedChanges,
        hasMessage: hasCommitMessage,
        hasUnresolvedConflicts: unresolvedConflictCount > 0,
        isCommitting,
        isRemoteOperationActive,
        isAbortingOperation,
        upstreamStatus: remoteStatus,
        prState: hostedReviewState,
        isPRStateLoading: isHostedReviewStateLoading,
        inFlightRemoteOpKind,
        hostedReviewCreation: createReviewHeaderEligibility,
        isHostedReviewCreationLoading:
          isHostedReviewCreationLoading && createReviewHeaderEligibility !== null,
        branchCommitsAhead:
          branchSummary?.status === 'ready' ? (branchSummary.commitsAhead ?? 0) : undefined,
        hasCurrentBranch: Boolean(branchName),
        isPrIntentInFlight: isCreatePrIntentInFlight,
        hasSuppressedGitHubPRState,
        prGenerating,
        isCreatingPr,
        hostedReviewReviewLabel
      },
      t
    )
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- translate() reads the UI language implicitly.
  }, [
    branchName,
    branchSummary?.commitsAhead,
    branchSummary?.status,
    hasCommitMessage,
    grouped.staged.length,
    hasPartiallyStagedChanges,
    hasStageableChanges,
    hasSuppressedGitHubPRState,
    hasUnstagedChanges,
    hostedReviewState,
    createReviewHeaderEligibility,
    hostedReviewReviewLabel,
    inFlightRemoteOpKind,
    isAbortingOperation,
    isCommitting,
    isCreatePrIntentInFlight,
    isCreatingPr,
    isHostedReviewCreationLoading,
    isHostedReviewStateLoading,
    isRemoteOperationActive,
    prGenerating,
    remoteStatus,
    unresolvedConflictCount,
    languageRevision,
    t
  ])
  const directCreatePrAction =
    createPrHeaderAction?.kind === 'create_pr' &&
    createReviewEligibility?.canCreate === true &&
    (!createPrHeaderAction.disabled || isCreatingPr || prGenerating)
      ? createPrHeaderAction
      : null
  const visibleCreatePrHeaderAction = resolveVisibleCreatePrHeaderAction({ createPrHeaderAction })
  const { rebaseBehindCount, rebaseBlockedByDirtyTree, rebaseContinueState } = rebaseMenu
  const { dropdownItems, gitMenuItems } = useMemo(() => {
    return buildSourceControlDropdowns(
      {
        stagedCount: grouped.staged.length,
        hasUnstagedChanges,
        hasStageableChanges,
        hasPartiallyStagedChanges,
        hasCommitMessage,
        unresolvedConflictCount,
        isCommitting,
        isRemoteOperationActive,
        isAbortingOperation,
        conflictOperation,
        upstreamStatus: remoteStatusForActions,
        prState: hostedReviewStateForActions,
        isPRStateLoading: isHostedReviewStateLoading,
        inFlightRemoteOpKind,
        hostedReviewCreation: createReviewEligibility,
        isPullRequestOperationActive: prGenerating || isCreatingPr || isCreatePrIntentInFlight,
        branchCommitsAhead:
          branchSummary?.status === 'ready' ? (branchSummary.commitsAhead ?? 0) : undefined,
        hasCurrentBranch: Boolean(branchName),
        canPushLinkedReviewWithoutUpstream: canUseHostedReviewPushTarget,
        rebaseBaseRef: effectiveBaseRef,
        rebaseBehindCount,
        rebaseBlockedByDirtyTree,
        rebaseContinueReady: rebaseContinueState === 'ready',
        suppressPullAfterRebase,
        divergedTwinsNextStep,
        primaryActionKind: primaryAction.disabled ? undefined : primaryAction.kind,
        primaryRequiresForceWithLease: primaryAction.requiresForceWithLease === true
      },
      t
    )
  }, [
    divergedTwinsNextStep,
    primaryAction,
    rebaseBehindCount,
    rebaseContinueState,
    rebaseBlockedByDirtyTree,
    suppressPullAfterRebase,
    hasCommitMessage,
    grouped.staged.length,
    hasStageableChanges,
    hasUnstagedChanges,
    hasPartiallyStagedChanges,
    isCommitting,
    conflictOperation,
    isAbortingOperation,
    isRemoteOperationActive,
    inFlightRemoteOpKind,
    createReviewEligibility,
    isCreatingPr,
    isCreatePrIntentInFlight,
    isHostedReviewStateLoading,
    hostedReviewStateForActions,
    prGenerating,
    canUseHostedReviewPushTarget,
    branchSummary?.commitsAhead,
    branchSummary?.status,
    branchName,
    effectiveBaseRef,
    remoteStatusForActions,
    unresolvedConflictCount,
    t
  ])
  return {
    // The eligibility the dropdown's Create item reflects, so its click follows the same blocker.
    createReviewEligibility,
    hasPartiallyStagedChanges,
    primaryAction,
    createPrHeaderAction,
    directCreatePrAction,
    visibleCreatePrHeaderAction,
    dropdownItems,
    gitMenuItems
  }
}

export type SourceControlActionModel = ReturnType<typeof useSourceControlActionModel>
