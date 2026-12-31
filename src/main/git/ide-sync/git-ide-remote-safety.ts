import { createHash } from 'node:crypto'
import type { GitRuntimeOptions } from '../command-runner/git-runtime-options'
import { runWithGitWorktreeOperationLock } from '../../../shared/git/worktrees/git-worktree-operation-lock'
import { trackGitOperationWriters } from '../command-runner/git-writer-lifetime'
import type { Exec } from './git-ide-common'

export async function withWorktreeWriteLock<T>(
  worktreePath: string,
  options: GitRuntimeOptions,
  run: (lockedOptions: GitRuntimeOptions) => Promise<T>
): Promise<T> {
  const lifetime = trackGitOperationWriters(options)
  return runWithGitWorktreeOperationLock(
    worktreePath,
    options.signal,
    () => run(lifetime.options),
    lifetime.waitForWriters
  )
}

export function isSafeRemoteLocation(url: string): boolean {
  if (!url || url.startsWith('-')) {
    return false
  }
  for (let index = 0; index < url.length; index++) {
    const code = url.charCodeAt(index)
    if (code <= 0x1f || code === 0x7f) {
      return false
    }
  }
  return true
}

export type RemoteEndpoints = {
  fetchUrls: string[]
  effectivePushUrls: string[]
  fingerprint: string
}

async function readConfigValues(exec: Exec, key: string): Promise<string[]> {
  try {
    const { stdout } = await exec(['config', '--get-all', key])
    return stdout
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
  } catch {
    return []
  }
}

export async function readRemoteEndpoints(exec: Exec, remote: string): Promise<RemoteEndpoints> {
  const fetchUrls = await readConfigValues(exec, `remote.${remote}.url`)
  const pushUrls = await readConfigValues(exec, `remote.${remote}.pushurl`)
  const effectivePushUrls = pushUrls.length > 0 ? pushUrls : fetchUrls
  const fingerprint = createHash('sha256')
    .update(
      JSON.stringify({
        fetchUrls,
        configuredPushUrls: pushUrls,
        effectivePushUrls
      })
    )
    .digest('hex')
  return { fetchUrls, effectivePushUrls, fingerprint }
}
