import type { GitRuntimeOptions } from '../command-runner/git-runtime-options'
import { readOperationInProgress } from '../source-control/mutations/git-conflict-operation'
import type {
  GitIdeContext,
  GitIdeLocalBranch,
  GitIdeRemote,
  GitIdeRemoteBranch,
  GitIdeTag
} from '../../../shared/git/ide-sync/git-ide-sync-types'
import {
  execFor,
  readHead,
  readWorkingTreeChanges,
  redactRemoteUrl,
  type Exec
} from './git-ide-common'

async function listRemotes(exec: Exec): Promise<GitIdeRemote[]> {
  const { stdout } = await exec(['remote'])
  const names = stdout
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
  const remotes: GitIdeRemote[] = []
  for (const name of names) {
    try {
      const { stdout: url } = await exec(['remote', 'get-url', name])
      remotes.push({ name, url: redactRemoteUrl(url.trim()) })
    } catch {
      // A remote without a URL cannot be fetched or pushed; omit it from the configurable list.
    }
  }
  return remotes.sort((a, b) => a.name.localeCompare(b.name))
}

async function listLocalBranches(exec: Exec): Promise<GitIdeLocalBranch[]> {
  const { stdout } = await exec([
    'for-each-ref',
    '--format=%(refname)%00%(objectname)%00%(upstream)',
    'refs/heads'
  ])
  const branches: GitIdeLocalBranch[] = []
  for (const line of stdout.split(/\r?\n/)) {
    if (!line) {
      continue
    }
    const [ref, oid, upstream = ''] = line.split('\0')
    if (!ref?.startsWith('refs/heads/') || !oid) {
      continue
    }
    const name = ref.slice('refs/heads/'.length)
    let upstreamRemote: string | null = null
    let upstreamBranch: string | null = null
    if (upstream.startsWith('refs/remotes/')) {
      const rest = upstream.slice('refs/remotes/'.length)
      const slash = rest.indexOf('/')
      if (slash > 0) {
        upstreamRemote = rest.slice(0, slash)
        upstreamBranch = rest.slice(slash + 1)
      }
    }
    branches.push({ name, oid, upstreamRemote, upstreamBranch })
  }
  return branches.sort((a, b) => a.name.localeCompare(b.name))
}

export async function listRemoteBranches(exec: Exec): Promise<GitIdeRemoteBranch[]> {
  const { stdout } = await exec([
    'for-each-ref',
    '--format=%(refname)%00%(objectname)',
    'refs/remotes'
  ])
  const branches: GitIdeRemoteBranch[] = []
  for (const line of stdout.split(/\r?\n/)) {
    if (!line) {
      continue
    }
    const [ref, oid] = line.split('\0')
    if (!ref?.startsWith('refs/remotes/') || !oid || ref.endsWith('/HEAD')) {
      continue
    }
    const rest = ref.slice('refs/remotes/'.length)
    const slash = rest.indexOf('/')
    if (slash <= 0) {
      continue
    }
    branches.push({
      remote: rest.slice(0, slash),
      name: rest.slice(slash + 1),
      ref,
      oid
    })
  }
  return branches.sort((a, b) => a.remote.localeCompare(b.remote) || a.name.localeCompare(b.name))
}

export async function listTags(exec: Exec): Promise<GitIdeTag[]> {
  const { stdout } = await exec([
    'for-each-ref',
    '--format=%(refname:short)%00%(objectname)%00%(objecttype)',
    'refs/tags'
  ])
  const tags: GitIdeTag[] = []
  for (const line of stdout.split(/\r?\n/)) {
    if (!line) {
      continue
    }
    const [name, oid, type] = line.split('\0')
    if (!name || !oid) {
      continue
    }
    tags.push({ name, oid, annotated: type === 'tag' })
  }
  return tags.sort((a, b) => a.name.localeCompare(b.name))
}

export async function readContext(
  exec: Exec,
  worktreePath: string,
  options: GitRuntimeOptions
): Promise<GitIdeContext> {
  const [{ head, branch }, remotes, localBranches, remoteBranches, tags, localChanges] =
    await Promise.all([
      readHead(exec),
      listRemotes(exec),
      listLocalBranches(exec),
      listRemoteBranches(exec),
      listTags(exec),
      readWorkingTreeChanges(exec)
    ])
  let operation: string | null = null
  try {
    operation = await readOperationInProgress(worktreePath, options)
  } catch {
    operation = null
  }
  return {
    worktreePath,
    head,
    currentBranch: branch,
    detached: branch === null,
    remotes,
    localBranches,
    remoteBranches,
    tags,
    dirty: localChanges.length > 0,
    operation
  }
}

export async function readRemoteDefaultBranch(
  exec: Exec,
  remote: string,
  remoteBranches: readonly GitIdeRemoteBranch[]
): Promise<string | null> {
  try {
    const { stdout } = await exec([
      'symbolic-ref',
      '--quiet',
      '--short',
      `refs/remotes/${remote}/HEAD`
    ])
    const full = stdout.trim()
    const prefix = `${remote}/`
    if (full.startsWith(prefix)) {
      return full.slice(prefix.length)
    }
  } catch {
    // Fall back to common default branch names below.
  }
  for (const name of ['main', 'master']) {
    if (remoteBranches.some((branch) => branch.remote === remote && branch.name === name)) {
      return name
    }
  }
  return null
}

export async function getGitIdeContext(
  worktreePath: string,
  options: GitRuntimeOptions
): Promise<GitIdeContext> {
  return readContext(execFor(worktreePath, options), worktreePath, options)
}
