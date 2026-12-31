import { randomUUID } from 'node:crypto'
import { stat } from 'node:fs/promises'
import { join } from 'node:path'
import { gitExecFileAsync } from '../command-runner/git-exec-file'
import {
  gitOptionsForWorktree,
  type GitRuntimeOptions
} from '../command-runner/git-runtime-options'
import { readOperationInProgress } from '../source-control/mutations/git-conflict-operation'
import type { GitIdeCommitSummary } from '../../../shared/git/ide-sync/git-ide-sync-types'

export type Exec = (args: string[]) => Promise<{ stdout: string; stderr: string }>
export type PullPreviewRecord = {
  kind: 'pull'
  worktreePath: string
  head: string
  branch: string
  remote: string
  sourceBranch: string
  remoteFingerprint: string
  sourceOid: string | null
}
export type PushPreviewRecord = {
  kind: 'push'
  worktreePath: string
  localBranch: string
  localOid: string
  remote: string
  targetBranch: string
  targetOid: string | null
  protectedTarget: boolean
  remoteFingerprint: string
  currentHead: string
  currentBranch: string | null
}
type PreviewRecord = PullPreviewRecord | PushPreviewRecord

const MAX_PREVIEWS = 200
const previews = new Map<string, PreviewRecord>()
const BRANCH_NAME = /^[^\s~^:?*[\\]+$/
const REMOTE_NAME = /^[A-Za-z0-9_][A-Za-z0-9_.-]{0,63}$/
export const COMMIT_OID = /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/i
export const MAX_PATCH_BYTES = 256 * 1024

export function execFor(path: string, options: GitRuntimeOptions): Exec {
  return (args) =>
    gitExecFileAsync(args, {
      ...gitOptionsForWorktree(path, options),
      maxBuffer: 8 * 1024 * 1024
    })
}

export function previewToken(record: PreviewRecord): string {
  const token = randomUUID()
  if (previews.size >= MAX_PREVIEWS) {
    const oldest = previews.keys().next().value
    if (oldest) {
      previews.delete(oldest)
    }
  }
  previews.set(token, record)
  return token
}

export function consumePreview(
  token: string,
  kind: PreviewRecord['kind'],
  path: string
): PreviewRecord {
  const record = previews.get(token)
  previews.delete(token)
  if (!record || record.kind !== kind || record.worktreePath !== path) {
    throw new Error('This preview is no longer valid. Preview again before confirming.')
  }
  return record
}

export async function gitRefExists(exec: Exec, ref: string): Promise<boolean> {
  try {
    await exec(['rev-parse', '--verify', `${ref}^{commit}`])
    return true
  } catch {
    return false
  }
}

export async function resolveCommit(exec: Exec, ref: string): Promise<string> {
  const { stdout } = await exec(['rev-parse', '--verify', `${ref}^{commit}`])
  const oid = stdout.trim()
  if (!COMMIT_OID.test(oid)) {
    throw new Error('Unable to resolve a commit')
  }
  return oid
}

export async function validateBranchName(exec: Exec, name: string): Promise<string> {
  const value = name.trim()
  if (!value || value.length > 255 || value.startsWith('-') || !BRANCH_NAME.test(value)) {
    throw new Error('Use a valid Git branch name')
  }
  await exec(['check-ref-format', '--branch', value])
  return value
}

export function validateRemoteName(name: string): string {
  const value = name.trim()
  if (!REMOTE_NAME.test(value) || value.endsWith('.') || value.includes('..')) {
    throw new Error('Use a valid remote name')
  }
  return value
}

function hasWhitespaceOrControl(value: string): boolean {
  for (let index = 0; index < value.length; index++) {
    const code = value.charCodeAt(index)
    if (code <= 0x1f || code === 0x7f || /\s/.test(value[index]!)) {
      return true
    }
  }
  return false
}

export function validateRemoteUrl(url: string): string {
  const value = url.trim()
  if (!value || value.length > 2048 || value.startsWith('-') || hasWhitespaceOrControl(value)) {
    throw new Error('Use a valid remote URL')
  }
  if (
    !/^(?:https?|ssh|git|file):\/\//i.test(value) &&
    !/^[^@\s/:]+@[^@\s/:]+:[^\s]+$/.test(value) &&
    !/^(?:[A-Za-z]:[\\/]|\/|\\\\)/.test(value)
  ) {
    throw new Error('Use an HTTPS, SSH, Git, file URL, or absolute local path')
  }
  return value
}

export function redactRemoteUrl(url: string): string {
  if (/^(?:https?|ssh|git):\/\//i.test(url)) {
    try {
      const parsed = new URL(url)
      if (parsed.username || parsed.password) {
        parsed.username = '***'
        parsed.password = ''
      }
      return parsed.toString().replace(/\/$/, '')
    } catch {
      return url.replace(/\/\/[^/@]+@/, '//***@')
    }
  }
  if (/^file:\/\//i.test(url)) {
    return url
  }
  return url.replace(/^([^@\s/:]+)@([^:]+:)/, '***@$2')
}

async function readGitDir(exec: Exec, path: string): Promise<string | null> {
  try {
    const { stdout } = await exec(['rev-parse', '--git-dir'])
    const gitDir = stdout.trim()
    if (!gitDir) {
      return null
    }
    return gitDir.startsWith('/') || /^[A-Za-z]:[\\/]/.test(gitDir) ? gitDir : join(path, gitDir)
  } catch {
    return null
  }
}

export async function readLastFetchedAt(exec: Exec, path: string): Promise<string | null> {
  const gitDir = await readGitDir(exec, path)
  if (!gitDir) {
    return null
  }
  try {
    const info = await stat(join(gitDir, 'FETCH_HEAD'))
    return info.mtime.toISOString()
  } catch {
    return null
  }
}

export async function readWorkingTreeChanges(
  exec: Exec
): Promise<{ path: string; status: string }[]> {
  const { stdout } = await exec(['status', '--porcelain=v1', '--untracked-files=normal'])
  const entries: { path: string; status: string }[] = []
  for (const line of stdout.split(/\r?\n/)) {
    if (!line.trim()) {
      continue
    }
    const status = line.slice(0, 2).trim() || '?'
    const rawPath = line.slice(3)
    const path = rawPath.includes(' -> ') ? rawPath.slice(rawPath.lastIndexOf(' -> ') + 4) : rawPath
    entries.push({ path, status })
    if (entries.length >= 500) {
      break
    }
  }
  return entries
}

export function parseCommitLines(stdout: string): GitIdeCommitSummary[] {
  const commits: GitIdeCommitSummary[] = []
  for (const record of stdout.split('\x1e')) {
    const trimmed = record.replace(/^\r?\n/, '')
    if (!trimmed) {
      continue
    }
    const [id, shortId, author, email, date, parents, subject] = trimmed.split('\0')
    if (!id || !shortId) {
      continue
    }
    commits.push({
      id,
      shortId,
      subject: subject ?? '',
      author: author ?? '',
      email: email ?? '',
      date: date ?? '',
      parents: (parents ?? '').split(/\s+/).filter(Boolean)
    })
  }
  return commits
}

export async function listCommits(exec: Exec, rangeArgs: string[]): Promise<GitIdeCommitSummary[]> {
  try {
    const { stdout } = await exec([
      'log',
      '--max-count=200',
      '--format=%H%x00%h%x00%an%x00%ae%x00%aI%x00%P%x00%s%x1e',
      ...rangeArgs,
      '--'
    ])
    return parseCommitLines(stdout)
  } catch {
    return []
  }
}

export async function readHead(
  exec: Exec
): Promise<{ head: string | null; branch: string | null }> {
  let head: string | null = null
  try {
    head = await resolveCommit(exec, 'HEAD')
  } catch {
    head = null
  }
  let branch: string | null = null
  try {
    const { stdout } = await exec(['symbolic-ref', '--quiet', '--short', 'HEAD'])
    branch = stdout.trim() || null
  } catch {
    branch = null
  }
  return { head, branch }
}

export async function assertCleanAndIdle(
  worktreePath: string,
  exec: Exec,
  options: GitRuntimeOptions,
  { clean = true }: { clean?: boolean } = {}
): Promise<void> {
  const operation = await readOperationInProgress(worktreePath, options)
  if (operation) {
    throw new Error(`Finish or abort the ${operation} in progress first.`)
  }
  if (clean) {
    const { stdout } = await exec(['status', '--porcelain', '--untracked-files=normal'])
    if (stdout.trim()) {
      throw new Error('Commit or stash changes first.')
    }
  }
}
