import type { GitRuntimeOptions } from '../command-runner/git-runtime-options'
import { normalizeGitErrorMessage } from '../../../shared/git/remotes/git-remote-error'
import {
  invalidateGitReadCaches,
  runWithGitReadCacheInvalidation
} from '../source-control/git-read-cache-invalidation'
import type {
  GitIdeContext,
  GitRemoteMutationRequest
} from '../../../shared/git/ide-sync/git-ide-sync-types'
import { execFor, validateRemoteName, validateRemoteUrl } from './git-ide-common'
import { withWorktreeWriteLock } from './git-ide-remote-safety'
import { readContext } from './git-ide-context'

export async function mutateGitRemotes(
  worktreePath: string,
  request: GitRemoteMutationRequest,
  options: GitRuntimeOptions
): Promise<GitIdeContext> {
  await withWorktreeWriteLock(worktreePath, options, async (lockedOptions) => {
    const exec = execFor(worktreePath, lockedOptions)
    await runWithGitReadCacheInvalidation(async () => {
      if (request.action === 'fetch') {
        const remote = validateRemoteName(request.name)
        const remotes = (await exec(['remote'])).stdout.split(/\r?\n/).map((line) => line.trim())
        if (!remotes.includes(remote)) {
          throw new Error('The selected remote no longer exists.')
        }
        try {
          await exec(['fetch', '--prune', remote])
        } catch (error) {
          throw new Error(normalizeGitErrorMessage(error, 'fetch'))
        }
        return
      }
      const name = validateRemoteName(request.name)
      const remotes = (await exec(['remote'])).stdout.split(/\r?\n/).map((line) => line.trim())
      switch (request.action) {
        case 'add': {
          if (remotes.includes(name)) {
            throw new Error('A remote with this name already exists.')
          }
          await exec(['remote', 'add', name, validateRemoteUrl(request.url ?? '')])
          break
        }
        case 'set-url': {
          if (!remotes.includes(name)) {
            throw new Error('The selected remote no longer exists.')
          }
          await exec(['remote', 'set-url', name, validateRemoteUrl(request.url ?? '')])
          break
        }
        case 'rename': {
          if (!remotes.includes(name)) {
            throw new Error('The selected remote no longer exists.')
          }
          const newName = validateRemoteName(request.newName ?? '')
          if (newName === name) {
            throw new Error('Choose a different remote name.')
          }
          if (remotes.includes(newName)) {
            throw new Error('A remote with this name already exists.')
          }
          await exec(['remote', 'rename', name, newName])
          break
        }
        case 'remove': {
          if (!remotes.includes(name)) {
            throw new Error('The selected remote no longer exists.')
          }
          await exec(['remote', 'remove', name])
          break
        }
        default:
          throw new Error('Unsupported remote operation')
      }
    })
  })
  invalidateGitReadCaches()
  return readContext(execFor(worktreePath, options), worktreePath, options)
}
