import { translate } from '@/i18n/i18n'
import type { Translate } from '@/i18n/use-translate'
import type { GitUpstreamStatus } from '../../../../../../shared/git/status/git-status-types'
import { deriveDropdownActionContext } from '../../../../../../shared/source-control/dropdown/source-control-dropdown-action-context'
import type {
  DropdownActionInputs,
  DropdownActionKind,
  DropdownItem
} from '../../../../../../shared/source-control/dropdown/source-control-dropdown-item-types'
import { buildRemoteDropdownItems } from '../../../../../../shared/source-control/dropdown/source-control-dropdown-remote-items'
import type { WorktreeGitIdentityDisplay } from '../../../../../../shared/worktree/row-display/git-identity-display'
import type { GitPushTarget } from '../../../../../../shared/worktree/types'
import { localizedRemoteCopy } from './source-control-dropdown-remote-localized-copy'

const HIDDEN_AFTER_ORCA_REBASE = new Set<DropdownActionKind>([
  'pull',
  'sync',
  'fast_forward',
  'push',
  'commit_sync'
])

function isHiddenAfterOrcaRebase(inputs: DropdownActionInputs, kind: DropdownActionKind): boolean {
  return (
    inputs.suppressPullAfterRebase === true &&
    HIDDEN_AFTER_ORCA_REBASE.has(kind) &&
    !(kind === 'pull' && inputs.divergedTwinsNextStep === 'force_push')
  )
}

function hasBranchRouting(status: GitUpstreamStatus | undefined): boolean {
  return (
    status !== undefined &&
    (status.trackingTarget !== undefined ||
      status.pullTarget !== undefined ||
      status.pushTarget !== undefined ||
      status.pushStatus !== undefined)
  )
}

function normalizedTargetName(name: string | undefined): string {
  return (name ?? '').replace(/^remotes\//, '')
}

function withPushRouting(
  push: DropdownItem,
  inputs: DropdownActionInputs,
  t: Translate
): DropdownItem {
  const ctx = deriveDropdownActionContext(inputs)
  const status = ctx.upstreamStatus
  if (!hasBranchRouting(status) || !status) {
    return push
  }
  if (
    ctx.upstreamLoading ||
    ctx.publishBlockedByDetachedHead ||
    ctx.pushBlockedByOpenHostedReviewTarget ||
    ctx.canPushUntrackedHostedReview ||
    !ctx.hasUpstream
  ) {
    return push
  }
  const targetName = status.pushTarget?.state === 'known' ? status.pushTarget.name : null
  if (targetName && normalizedTargetName(status.upstreamName) === targetName) {
    return push
  }
  const copy = localizedRemoteCopy(t)
  const { status: _status, statusTone: _tone, idle: _idle, title: _title, ...rest } = push
  if (targetName && status.pushStatus?.state === 'known') {
    const { ahead, behind } = status.pushStatus
    if (ahead > 0) {
      return {
        ...rest,
        status: `↑${ahead}`,
        statusTone: 'active',
        title:
          behind > 0
            ? copy.pushMayNeedSync
            : t(
                'components.sourceControlGitMenu.pushCountToTarget',
                '推送 {{count}} 个提交到 {{target}}',
                { count: ahead, target: targetName }
              )
      }
    }
    return {
      ...rest,
      status: copy.statusUpToDate,
      idle: true,
      title: copy.nothingToPushTo(targetName)
    }
  }
  return {
    ...rest,
    status: t('components.sourceControlGitMenu.pushStatusUnknown', '未知'),
    title: targetName
      ? t(
          'components.sourceControlGitMenu.pushStatusUnavailableTitle',
          '无法读取 {{target}} 的推送状态；推送将按 Git 配置写入该目标',
          { target: targetName }
        )
      : t(
          'components.sourceControlGitMenu.pushTargetUnknownTitle',
          '无法确定推送目标；请检查 Git 远程与推送配置'
        )
  }
}

/** Git menu actions stay visible for discoverability; unavailable actions carry disabled + title. */
export function resolveGitMenuItems(
  inputs: DropdownActionInputs,
  t: Translate = translate
): DropdownItem[] {
  const ctx = deriveDropdownActionContext(inputs)
  const { fetch, pull, push } = buildRemoteDropdownItems(ctx, localizedRemoteCopy(t))
  const lockedFetch: DropdownItem = ctx.isPullRequestOperationActive
    ? {
        ...fetch,
        title: t('components.sourceControlGitMenu.hostedReviewProgress', '托管评审操作进行中…'),
        disabled: true
      }
    : fetch
  const conflictPaused = ctx.conflictOperation !== 'unknown'
  const gate = (item: DropdownItem): DropdownItem => ({
    ...item,
    disabled: Boolean(item.disabled || conflictPaused || isHiddenAfterOrcaRebase(inputs, item.kind))
  })
  return [lockedFetch, gate(pull), gate(withPushRouting(push, inputs, t))]
}

export type GitMenuTargetState = 'loading' | 'known' | 'unset' | 'unknown'

export type GitMenuRoutingDisplayState = 'loading' | 'unavailable' | 'ready'

/** Never keep the previous target's Push counts visible while a new route snapshot is pending. */
export function resolveGitMenuDisplayItems(
  items: DropdownItem[],
  routingState: GitMenuRoutingDisplayState,
  t: Translate = translate
): DropdownItem[] {
  if (routingState === 'ready') {
    return items
  }
  return items.map((entry) => {
    if (entry.kind !== 'push') {
      return entry
    }
    if (routingState === 'loading') {
      return {
        ...entry,
        status: undefined,
        statusTone: undefined,
        idle: undefined,
        title: t('components.sourceControlGitMenu.checkingPushStatus', '检查推送状态…')
      }
    }
    return {
      ...entry,
      status: t('components.sourceControlGitMenu.pushStatusUnknown', '未知'),
      statusTone: undefined,
      idle: undefined,
      title: t(
        'components.sourceControlGitMenu.pushTargetUnknownTitle',
        '无法确定推送目标；请检查 Git 远程与推送配置'
      )
    }
  })
}

export type GitMenuRemoteTarget = {
  name: string | null
  state: GitMenuTargetState
}

export type GitMenuBranchSummary = {
  branchName: string | null
  tracking: GitMenuRemoteTarget
  pullTarget: GitMenuRemoteTarget
  pushTarget: GitMenuRemoteTarget
}

function targetFromResolution(
  target: GitUpstreamStatus['trackingTarget'] | undefined
): GitMenuRemoteTarget {
  if (!target) {
    return { name: null, state: 'unknown' }
  }
  if (target.state === 'known') {
    return { name: target.name, state: 'known' }
  }
  return { name: null, state: target.state }
}

export function resolveGitMenuBranchSummary(input: {
  branchName: string
  gitIdentityDisplay: WorktreeGitIdentityDisplay | null
  upstreamStatus:
    | Pick<
        GitUpstreamStatus,
        'hasUpstream' | 'upstreamName' | 'trackingTarget' | 'pullTarget' | 'pushTarget'
      >
    | undefined
  pushTarget: GitPushTarget | null | undefined
  routingLoading?: boolean
}): GitMenuBranchSummary {
  const branchName =
    input.branchName.trim() ||
    (input.gitIdentityDisplay?.kind === 'detached'
      ? input.gitIdentityDisplay.sourceControlLabel
      : null)
  const pushTarget = input.pushTarget ?? null
  if (input.routingLoading || input.upstreamStatus === undefined) {
    const loading = { name: null, state: 'loading' as const }
    return { branchName, tracking: loading, pullTarget: loading, pushTarget: loading }
  }
  const status = input.upstreamStatus
  if (hasBranchRouting(status as GitUpstreamStatus)) {
    return {
      branchName,
      tracking: targetFromResolution(
        (status as Pick<GitUpstreamStatus, 'trackingTarget'>).trackingTarget
      ),
      pullTarget: targetFromResolution(
        (status as Pick<GitUpstreamStatus, 'pullTarget'>).pullTarget
      ),
      pushTarget: targetFromResolution((status as Pick<GitUpstreamStatus, 'pushTarget'>).pushTarget)
    }
  }
  const actionTargetName = status.upstreamName?.trim() || null
  return {
    branchName,
    tracking: { name: null, state: 'unknown' },
    pullTarget:
      status.hasUpstream && actionTargetName
        ? { name: actionTargetName, state: 'known' }
        : { name: null, state: 'unset' },
    pushTarget: pushTarget
      ? {
          name: `${pushTarget.remoteName}/${pushTarget.branchName}`,
          state: 'known'
        }
      : { name: null, state: 'unknown' }
  }
}
