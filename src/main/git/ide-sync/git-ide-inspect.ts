import type { GitRuntimeOptions } from '../command-runner/git-runtime-options'
import type {
  GitIdeCommitPreview,
  GitIdeCompareRefResult
} from '../../../shared/git/ide-sync/git-ide-sync-types'
import {
  COMMIT_OID,
  MAX_PATCH_BYTES,
  execFor,
  listCommits,
  readHead,
  resolveCommit
} from './git-ide-common'

export async function getGitCommitPreview(
  worktreePath: string,
  commitOid: string,
  options: GitRuntimeOptions
): Promise<GitIdeCommitPreview> {
  if (!COMMIT_OID.test(commitOid)) {
    throw new Error('Invalid commit id')
  }
  const exec = execFor(worktreePath, options)
  const oid = await resolveCommit(exec, commitOid)
  const files: GitIdeCommitPreview['files'] = []
  try {
    const { stdout: statusOut } = await exec([
      'show',
      '--format=',
      '--name-status',
      '-z',
      '--no-renames',
      '--first-parent',
      oid,
      '--'
    ])
    const tokens = statusOut.split('\0').filter(Boolean)
    for (let index = 0; index < tokens.length; index += 2) {
      const status = tokens[index]
      const filePath = tokens[index + 1]
      if (!status || !filePath) {
        break
      }
      files.push({ status: status.trim(), path: filePath })
    }
  } catch {
    // Merge or root commits still have a patch even when name-status cannot be read.
  }
  let patch = ''
  try {
    const { stdout } = await exec([
      'show',
      '--format=',
      '--patch',
      '--no-ext-diff',
      '--no-textconv',
      '--no-renames',
      '--first-parent',
      oid,
      '--'
    ])
    patch = stdout
  } catch {
    patch = ''
  }
  const truncated = patch.length > MAX_PATCH_BYTES
  return {
    commitOid: oid,
    files,
    patch: truncated ? patch.slice(0, MAX_PATCH_BYTES) : patch,
    truncated
  }
}

export async function compareGitRef(
  worktreePath: string,
  ref: string,
  options: GitRuntimeOptions
): Promise<GitIdeCompareRefResult> {
  if (
    !/^(?:refs\/(?:heads|remotes|tags)\/[^\0\s]+|[a-f0-9]{40}|[a-f0-9]{64})$/i.test(ref) ||
    ref.startsWith('-')
  ) {
    throw new Error('Invalid comparison target')
  }
  const exec = execFor(worktreePath, options)
  const [{ head }, refOid] = await Promise.all([readHead(exec), resolveCommit(exec, ref)])
  if (!head) {
    throw new Error('No local commits to compare.')
  }
  let mergeBase: string | null = null
  try {
    mergeBase = (await exec(['merge-base', head, refOid])).stdout.trim() || null
  } catch {
    mergeBase = null
  }
  let ahead = 0
  let behind = 0
  try {
    const { stdout } = await exec(['rev-list', '--left-right', '--count', `${head}...${refOid}`])
    const [aheadText, behindText] = stdout.trim().split(/\s+/)
    ahead = Number.parseInt(aheadText ?? '0', 10) || 0
    behind = Number.parseInt(behindText ?? '0', 10) || 0
  } catch {
    ahead = 0
    behind = 0
  }
  const [aheadCommits, behindCommits, files] = await Promise.all([
    listCommits(exec, [`${refOid}..${head}`]),
    listCommits(exec, [`${head}..${refOid}`]),
    (async (): Promise<GitIdeCompareRefResult['files']> => {
      try {
        const { stdout } = await exec([
          'diff',
          '--name-status',
          '-z',
          '--no-renames',
          refOid,
          head,
          '--'
        ])
        const tokens = stdout.split('\0').filter(Boolean)
        const result: GitIdeCompareRefResult['files'] = []
        for (let index = 0; index < tokens.length; index += 2) {
          const status = tokens[index]
          const filePath = tokens[index + 1]
          if (!status || !filePath) {
            break
          }
          result.push({ status: status.trim(), path: filePath })
        }
        return result
      } catch {
        return []
      }
    })()
  ])
  return {
    head,
    ref,
    refOid,
    mergeBase,
    ahead,
    behind,
    aheadCommits,
    behindCommits,
    files
  }
}
