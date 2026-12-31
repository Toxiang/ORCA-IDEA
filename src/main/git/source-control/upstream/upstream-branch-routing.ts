import type {
  GitPushStatus,
  GitRemoteTargetResolution,
  GitUpstreamStatus
} from '../../../../shared/git/status/git-status-types'
import { getPublishTargetStatus } from '../../../../shared/git/remotes/git-publish-target-status'

export function remoteTarget(remoteName: string, branchName: string): GitRemoteTargetResolution {
  return {
    state: 'known',
    remoteName,
    branchName,
    name: `${remoteName}/${branchName}`
  }
}

function normalizedUpstreamName(name: string | undefined): string {
  return (name ?? '').replace(/^remotes\//, '')
}

export async function readPushStatus(
  execGit: (args: string[]) => Promise<{ stdout: string }>,
  baseStatus: GitUpstreamStatus,
  pushTarget: GitRemoteTargetResolution
): Promise<GitPushStatus> {
  if (pushTarget.state !== 'known' || !pushTarget.remoteName) {
    return {
      state: 'unknown',
      reason: pushTarget.state === 'unset' ? 'push-target-unset' : 'push-target-unknown'
    }
  }
  if (
    baseStatus.hasUpstream &&
    baseStatus.upstreamName &&
    normalizedUpstreamName(baseStatus.upstreamName) === pushTarget.name
  ) {
    return { state: 'known', ahead: baseStatus.ahead, behind: baseStatus.behind }
  }
  try {
    const status = await getPublishTargetStatus(execGit, {
      remoteName: pushTarget.remoteName,
      branchName: pushTarget.branchName
    })
    return status.hasUpstream
      ? { state: 'known', ahead: status.ahead, behind: status.behind }
      : { state: 'unknown', reason: 'remote-tracking-ref-missing' }
  } catch {
    return { state: 'unknown', reason: 'comparison-unavailable' }
  }
}
