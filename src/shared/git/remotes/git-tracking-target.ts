import type { GitRemoteTargetResolution } from '../status/git-status-types'
import type { GitUpstreamStatus } from '../status/git-status-types'
import { createGitConfigSnapshotRunner } from '../commands/git-config-snapshot-runner'
import type { GitCommandRunner } from './git-effective-upstream'
import { getConfiguredUpstream } from './git-effective-upstream'

export type EffectiveGitUpstreamStatusWithRoute = {
  status: GitUpstreamStatus
  trackingTarget: GitRemoteTargetResolution
  pullTarget: GitRemoteTargetResolution
}

export async function resolveConfiguredGitTrackingTarget(
  execGit: GitCommandRunner
): Promise<GitRemoteTargetResolution> {
  const runGit = createGitConfigSnapshotRunner(execGit)
  try {
    const configured = await getConfiguredUpstream(runGit)
    return configured
      ? {
          state: 'known',
          remoteName: configured.remoteName,
          branchName: configured.branchName,
          name: configured.upstreamName
        }
      : { state: 'unset' }
  } catch {
    return { state: 'unknown', reason: 'tracking-read-failed' }
  }
}
