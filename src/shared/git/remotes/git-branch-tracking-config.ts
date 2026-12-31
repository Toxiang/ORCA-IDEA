import type { GitCommandRunner } from './git-effective-upstream'
import { getGitConfigValue } from './git-configured-branch-target'
import { getGitCurrentBranchName } from '../refs/git-current-branch'

/** Both halves of branch.<name>.remote/merge exist, so plain Push must not rewrite tracking. */
export async function hasConfiguredBranchTracking(
  runGit: GitCommandRunner,
  currentBranchName: string
): Promise<boolean> {
  const [remote, merge] = await Promise.all([
    getGitConfigValue(runGit, `branch.${currentBranchName}.remote`),
    getGitConfigValue(runGit, `branch.${currentBranchName}.merge`)
  ])
  return Boolean(remote?.trim() && merge?.trim())
}

export async function hasExistingGitTracking(runGit: GitCommandRunner): Promise<boolean> {
  const branch = await getGitCurrentBranchName(runGit)
  return branch ? hasConfiguredBranchTracking(runGit, branch) : false
}
