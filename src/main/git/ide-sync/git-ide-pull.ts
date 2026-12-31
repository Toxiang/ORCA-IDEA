import type { GitRuntimeOptions } from '../command-runner/git-runtime-options'
import { normalizeGitErrorMessage } from '../../../shared/git/remotes/git-remote-error'
import { readOperationInProgress } from '../source-control/mutations/git-conflict-operation'
import { runWithGitReadCacheInvalidation } from '../source-control/git-read-cache-invalidation'
import type {
  GitPullExecuteRequest,
  GitPullPreview,
  GitPullPreviewRequest
} from '../../../shared/git/ide-sync/git-ide-sync-types'
import {
  consumePreview,
  execFor,
  gitRefExists,
  previewToken,
  readHead,
  readLastFetchedAt,
  readWorkingTreeChanges,
  redactRemoteUrl,
  resolveCommit,
  validateBranchName,
  validateRemoteName
} from './git-ide-common'
import { readRemoteEndpoints, withWorktreeWriteLock } from './git-ide-remote-safety'
import { readContext } from './git-ide-context'

export async function getGitPullPreview(
  worktreePath: string,
  request: GitPullPreviewRequest,
  options: GitRuntimeOptions
): Promise<GitPullPreview> {
  const exec = execFor(worktreePath, options)
  const context = await readContext(exec, worktreePath, options)
  if (context.detached || !context.currentBranch || !context.head) {
    throw new Error('Check out a local branch before pulling.')
  }
  const currentBranch = context.localBranches.find(
    (branch) => branch.name === context.currentBranch
  )
  const remote =
    request.remote?.trim() ||
    currentBranch?.upstreamRemote ||
    context.remotes.find((entry) => entry.name === 'origin')?.name ||
    context.remotes[0]?.name ||
    ''
  if (!remote || !context.remotes.some((entry) => entry.name === remote)) {
    throw new Error('Choose an existing remote to pull from.')
  }
  const endpoints = await readRemoteEndpoints(exec, remote)
  if (endpoints.fetchUrls.length === 0) {
    throw new Error('The selected remote has no fetch URL.')
  }
  const sourceBranch = await validateBranchName(
    exec,
    request.sourceBranch?.trim() ||
      (currentBranch?.upstreamRemote === remote ? currentBranch.upstreamBranch : null) ||
      context.currentBranch
  )
  const sourceRef = `refs/remotes/${remote}/${sourceBranch}`
  const sourceOid = (await gitRefExists(exec, sourceRef))
    ? await resolveCommit(exec, sourceRef)
    : null
  let ahead: number | null = null
  let behind: number | null = null
  if (sourceOid) {
    try {
      const { stdout } = await exec(['rev-list', '--left-right', '--count', `HEAD...${sourceOid}`])
      const [aheadText, behindText] = stdout.trim().split(/\s+/)
      if (aheadText && behindText) {
        ahead = Number.parseInt(aheadText, 10)
        behind = Number.parseInt(behindText, 10)
      }
    } catch {
      ahead = null
      behind = null
    }
  }
  const localChanges = await readWorkingTreeChanges(exec)
  const operation = context.operation
  const canPull = operation === null
  const token = previewToken({
    kind: 'pull',
    worktreePath,
    head: context.head,
    branch: context.currentBranch,
    remote,
    sourceBranch,
    remoteFingerprint: endpoints.fingerprint,
    sourceOid
  })
  return {
    token,
    basis: 'local-cache',
    head: context.head,
    branch: context.currentBranch,
    remote,
    fetchUrl: redactRemoteUrl(endpoints.fetchUrls[0]!),
    sourceBranch,
    sourceRef,
    sourceOid,
    ahead,
    behind,
    localChanges,
    operation,
    lastFetchedAt: await readLastFetchedAt(exec, worktreePath),
    canPull,
    ...(canPull ? {} : { reason: `Finish or abort the ${operation} in progress before pulling.` })
  }
}

export async function executeGitPull(
  worktreePath: string,
  request: GitPullExecuteRequest,
  options: GitRuntimeOptions
): Promise<void> {
  await withWorktreeWriteLock(worktreePath, options, async (lockedOptions) => {
    const exec = execFor(worktreePath, lockedOptions)
    const record = consumePreview(request.token, 'pull', worktreePath)
    if (record.kind !== 'pull') {
      throw new Error('Invalid pull preview')
    }
    if (
      record.head !== request.head ||
      record.remote !== request.remote ||
      record.sourceBranch !== request.sourceBranch
    ) {
      throw new Error('The repository or pull target changed. Preview again.')
    }
    const { head, branch } = await readHead(exec)
    if (head !== record.head || branch !== record.branch) {
      throw new Error('The local branch or HEAD changed. Preview again.')
    }
    const operation = await readOperationInProgress(worktreePath, lockedOptions)
    if (operation) {
      throw new Error(`Finish or abort the ${operation} in progress before pulling.`)
    }
    const remote = validateRemoteName(request.remote)
    const sourceBranch = await validateBranchName(exec, request.sourceBranch)
    const endpoints = await readRemoteEndpoints(exec, remote)
    if (endpoints.fetchUrls.length === 0) {
      throw new Error('The selected remote no longer exists.')
    }
    if (endpoints.fingerprint !== record.remoteFingerprint) {
      throw new Error('The remote URL changed since preview. Preview again.')
    }
    const sourceRef = `refs/remotes/${remote}/${sourceBranch}`
    const sourceOid = (await gitRefExists(exec, sourceRef))
      ? await resolveCommit(exec, sourceRef)
      : null
    if (sourceOid !== record.sourceOid) {
      throw new Error('The pull source changed since preview. Preview again.')
    }
    const strategyArgs =
      request.strategy === 'rebase'
        ? ['--rebase']
        : request.strategy === 'ff-only'
          ? ['--ff-only']
          : ['--no-rebase', '--no-edit']
    try {
      await runWithGitReadCacheInvalidation(() =>
        exec(['pull', ...strategyArgs, '--end-of-options', remote, sourceBranch]).then(
          () => undefined
        )
      )
    } catch (error) {
      throw new Error(normalizeGitErrorMessage(error, 'pull'))
    }
  })
}
