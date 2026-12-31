import type { GitRuntimeOptions } from '../command-runner/git-runtime-options'
import { normalizeGitErrorMessage } from '../../../shared/git/remotes/git-remote-error'
import { readOperationInProgress } from '../source-control/mutations/git-conflict-operation'
import { runWithGitReadCacheInvalidation } from '../source-control/git-read-cache-invalidation'
import type {
  GitBranchOpRequest,
  GitBranchOpResult
} from '../../../shared/git/ide-sync/git-ide-sync-types'
import {
  COMMIT_OID,
  assertCleanAndIdle,
  execFor,
  gitRefExists,
  readHead,
  resolveCommit,
  validateBranchName,
  validateRemoteName
} from './git-ide-common'
import { withWorktreeWriteLock } from './git-ide-remote-safety'
import { listRemoteBranches, readRemoteDefaultBranch } from './git-ide-context'

export async function runGitBranchOperation(
  worktreePath: string,
  request: GitBranchOpRequest,
  options: GitRuntimeOptions
): Promise<GitBranchOpResult> {
  return withWorktreeWriteLock(worktreePath, options, async (lockedOptions) => {
    const exec = execFor(worktreePath, lockedOptions)
    const { branch: currentBranch } = await readHead(exec)
    try {
      await runWithGitReadCacheInvalidation(async () => {
        const operation = await readOperationInProgress(worktreePath, lockedOptions)
        if (operation) {
          throw new Error(`Finish or abort the ${operation} in progress first.`)
        }
        switch (request.action) {
          case 'checkout': {
            const name = await validateBranchName(exec, request.name ?? '')
            if (!(await gitRefExists(exec, `refs/heads/${name}`))) {
              throw new Error('The local branch no longer exists.')
            }
            await assertCleanAndIdle(worktreePath, exec, lockedOptions)
            await exec(['checkout', name])
            return
          }
          case 'checkout-track': {
            const remote = validateRemoteName(request.remote ?? '')
            const branch = await validateBranchName(exec, request.branch ?? '')
            const remoteRef = `refs/remotes/${remote}/${branch}`
            if (!(await gitRefExists(exec, remoteRef))) {
              throw new Error('The remote branch no longer exists.')
            }
            if (await gitRefExists(exec, `refs/heads/${branch}`)) {
              throw new Error('A local branch with this name already exists.')
            }
            await assertCleanAndIdle(worktreePath, exec, lockedOptions)
            await exec(['switch', '-c', branch, '--track', `${remote}/${branch}`])
            return
          }
          case 'create-branch': {
            const name = await validateBranchName(exec, request.name ?? '')
            const startRef = request.startRef ?? ''
            if (
              !startRef ||
              (!/^refs\/(?:heads|remotes|tags)\/[^\0\s]+$/.test(startRef) &&
                !COMMIT_OID.test(startRef))
            ) {
              throw new Error('Invalid branch start point')
            }
            const startOid = await resolveCommit(exec, startRef)
            await exec(['branch', '--no-track', '--', name, startOid])
            return
          }
          case 'rename-branch': {
            const oldName = await validateBranchName(exec, request.name ?? '')
            const newName = await validateBranchName(exec, request.newName ?? '')
            if (!(await gitRefExists(exec, `refs/heads/${oldName}`))) {
              throw new Error('The local branch no longer exists.')
            }
            if (await gitRefExists(exec, `refs/heads/${newName}`)) {
              throw new Error('A branch with that name already exists.')
            }
            await exec(['branch', '-m', oldName, newName])
            return
          }
          case 'delete-local': {
            const name = await validateBranchName(exec, request.name ?? '')
            if (name === currentBranch) {
              throw new Error('The current branch cannot be deleted.')
            }
            if (!(await gitRefExists(exec, `refs/heads/${name}`))) {
              throw new Error('The local branch no longer exists.')
            }
            await exec(['branch', '-d', name])
            return
          }
          case 'delete-remote': {
            const remote = validateRemoteName(request.remote ?? '')
            const branch = await validateBranchName(exec, request.branch ?? '')
            const expectedOid = request.expectedOid ?? ''
            if (!COMMIT_OID.test(expectedOid)) {
              throw new Error('Deleting a remote branch requires the preview commit id.')
            }
            if (branch === 'main' || branch === 'master') {
              throw new Error('Default or protected remote branches cannot be deleted here.')
            }
            const remoteBranches = await listRemoteBranches(exec)
            const defaultBranch = await readRemoteDefaultBranch(exec, remote, remoteBranches)
            if (defaultBranch && branch === defaultBranch) {
              throw new Error('Default or protected remote branches cannot be deleted here.')
            }
            const remoteRef = `refs/remotes/${remote}/${branch}`
            if (!(await gitRefExists(exec, remoteRef))) {
              throw new Error('The remote branch no longer exists.')
            }
            const actualOid = await resolveCommit(exec, remoteRef)
            if (actualOid !== expectedOid) {
              throw new Error('The remote branch moved. Refresh and confirm again.')
            }
            await exec([
              'push',
              `--force-with-lease=refs/heads/${branch}:${expectedOid}`,
              '--end-of-options',
              remote,
              `:refs/heads/${branch}`
            ])
            return
          }
          case 'merge':
          case 'rebase': {
            const ref = request.ref ?? ''
            if (!/^refs\/(?:heads|remotes|tags)\/[^\0\s]+$/.test(ref) && !COMMIT_OID.test(ref)) {
              throw new Error('Invalid branch reference')
            }
            const oid = await resolveCommit(exec, ref)
            await assertCleanAndIdle(worktreePath, exec, lockedOptions)
            await exec(request.action === 'merge' ? ['merge', '--no-edit', oid] : ['rebase', oid])
            return
          }
          case 'push-tag': {
            const remote = validateRemoteName(request.remote ?? '')
            const tag = await validateBranchName(exec, request.branch ?? '')
            if (!(await gitRefExists(exec, `refs/tags/${tag}`))) {
              throw new Error('The tag no longer exists.')
            }
            const remoteList = (await exec(['remote'])).stdout
              .split(/\r?\n/)
              .map((line) => line.trim())
            if (!remoteList.includes(remote)) {
              throw new Error('The selected remote no longer exists.')
            }
            await exec(['push', '--end-of-options', remote, `refs/tags/${tag}`])
            return
          }
          case 'set-upstream': {
            const branch = await validateBranchName(exec, request.name ?? '')
            const remote = validateRemoteName(request.remote ?? '')
            const remoteBranch = await validateBranchName(exec, request.branch ?? branch)
            if (!(await gitRefExists(exec, `refs/heads/${branch}`))) {
              throw new Error('The local branch no longer exists.')
            }
            if (!(await gitRefExists(exec, `refs/remotes/${remote}/${remoteBranch}`))) {
              throw new Error('The remote branch no longer exists.')
            }
            await exec(['branch', `--set-upstream-to=${remote}/${remoteBranch}`, branch])
            return
          }
          default:
            throw new Error('Unsupported branch operation')
        }
      })
    } catch (error) {
      throw new Error(normalizeGitErrorMessage(error))
    }
    return { message: undefined }
  })
}
