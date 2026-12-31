import type { GitRuntimeOptions } from '../command-runner/git-runtime-options'
import { normalizeGitErrorMessage } from '../../../shared/git/remotes/git-remote-error'
import { readOperationInProgress } from '../source-control/mutations/git-conflict-operation'
import { runWithGitReadCacheInvalidation } from '../source-control/git-read-cache-invalidation'
import type {
  GitPushExecuteRequest,
  GitPushExecuteResult,
  GitPushPreview,
  GitPushPreviewRequest
} from '../../../shared/git/ide-sync/git-ide-sync-types'
import {
  consumePreview,
  execFor,
  gitRefExists,
  listCommits,
  previewToken,
  readHead,
  redactRemoteUrl,
  resolveCommit,
  validateBranchName,
  validateRemoteName
} from './git-ide-common'
import {
  isSafeRemoteLocation,
  readRemoteEndpoints,
  withWorktreeWriteLock
} from './git-ide-remote-safety'
import {
  listRemoteBranches,
  listTags,
  readContext,
  readRemoteDefaultBranch
} from './git-ide-context'

async function readRemoteTargetOid(
  exec: (args: string[]) => Promise<{ stdout: string; stderr: string }>,
  location: string,
  targetBranch: string
): Promise<string | null> {
  if (!isSafeRemoteLocation(location)) {
    throw new Error('The configured push URL is not safe to use.')
  }
  const { stdout } = await exec(['ls-remote', '--heads', location, `refs/heads/${targetBranch}`])
  const line = stdout
    .split(/\r?\n/)
    .map((entry) => entry.trim())
    .find((entry) => entry.endsWith(`\trefs/heads/${targetBranch}`))
  if (!line) {
    return null
  }
  const oid = line.split(/\s+/)[0] ?? ''
  return /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/i.test(oid) ? oid : null
}

export async function getGitPushPreview(
  worktreePath: string,
  request: GitPushPreviewRequest,
  options: GitRuntimeOptions
): Promise<GitPushPreview> {
  const exec = execFor(worktreePath, options)
  const context = await readContext(exec, worktreePath, options)
  const localBranchName = await validateBranchName(
    exec,
    request.localBranch?.trim() || context.currentBranch || ''
  )
  const localRef = `refs/heads/${localBranchName}`
  if (!(await gitRefExists(exec, localRef))) {
    throw new Error('The local branch no longer exists.')
  }
  const localOid = await resolveCommit(exec, localRef)
  const localInfo = context.localBranches.find((branch) => branch.name === localBranchName)
  const remote =
    request.remote?.trim() ||
    localInfo?.upstreamRemote ||
    context.remotes.find((entry) => entry.name === 'origin')?.name ||
    context.remotes[0]?.name ||
    ''
  if (!remote || !context.remotes.some((entry) => entry.name === remote)) {
    throw new Error('Choose an existing remote to push to.')
  }
  const endpoints = await readRemoteEndpoints(exec, remote)
  if (endpoints.fetchUrls.length === 0) {
    throw new Error('The selected remote has no fetch URL.')
  }
  const targetBranch = await validateBranchName(
    exec,
    request.targetBranch?.trim() || localBranchName
  )
  const targetRef = `refs/remotes/${remote}/${targetBranch}`
  const targetOid = (await gitRefExists(exec, targetRef))
    ? await resolveCommit(exec, targetRef)
    : null
  const targetExists = targetOid !== null
  const remoteBranches = await listRemoteBranches(exec)
  const defaultBranch = await readRemoteDefaultBranch(exec, remote, remoteBranches)
  let baseRef: string | null = targetExists ? targetRef : null
  if (!baseRef && defaultBranch) {
    const candidate = `refs/remotes/${remote}/${defaultBranch}`
    if (await gitRefExists(exec, candidate)) {
      baseRef = candidate
    }
  }
  const commits = await listCommits(exec, baseRef ? [`${baseRef}..${localRef}`] : [localRef])
  const tags = await listTags(exec)
  let branchTags = 0
  try {
    const { stdout } = await exec(['tag', '--merged', localRef, '--format=%(refname:short)'])
    const annotated = new Set(tags.filter((tag) => tag.annotated).map((tag) => tag.name))
    branchTags = stdout
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((name) => name && annotated.has(name)).length
  } catch {
    branchTags = 0
  }
  const protectedTarget =
    targetBranch === 'main' ||
    targetBranch === 'master' ||
    (defaultBranch !== null && targetBranch === defaultBranch)
  const operation = context.operation
  const multiplePushUrls = endpoints.effectivePushUrls.length !== 1
  const canPush = operation === null && !multiplePushUrls
  const head = context.head ?? ''
  const token = previewToken({
    kind: 'push',
    worktreePath,
    localBranch: localBranchName,
    localOid,
    remote,
    targetBranch,
    targetOid,
    protectedTarget,
    remoteFingerprint: endpoints.fingerprint,
    currentHead: head,
    currentBranch: context.currentBranch
  })
  return {
    token,
    basis: 'local-cache',
    head,
    localBranch: localBranchName,
    localOid,
    remote,
    fetchUrl: redactRemoteUrl(endpoints.fetchUrls[0]!),
    pushUrl: endpoints.effectivePushUrls.map(redactRemoteUrl).join(', '),
    targetBranch,
    targetRef,
    targetExists,
    targetOid,
    commits,
    branchTags,
    allTags: tags.length,
    protectedTarget,
    forceAllowed: !protectedTarget && targetExists,
    ...(protectedTarget
      ? { protectedReason: `${targetBranch} is a protected branch. Force push is disabled.` }
      : {}),
    canPush,
    ...(canPush
      ? {}
      : {
          reason: multiplePushUrls
            ? 'This remote has multiple push URLs. Pushing would target more than one repository, so it is disabled.'
            : `Finish or abort the ${operation} in progress before pushing.`
        })
  }
}

export async function executeGitPush(
  worktreePath: string,
  request: GitPushExecuteRequest,
  options: GitRuntimeOptions
): Promise<GitPushExecuteResult> {
  return withWorktreeWriteLock(worktreePath, options, async (lockedOptions) => {
    const exec = execFor(worktreePath, lockedOptions)
    const record = consumePreview(request.token, 'push', worktreePath)
    if (record.kind !== 'push') {
      throw new Error('Invalid push preview')
    }
    if (
      record.localBranch !== request.localBranch ||
      record.localOid !== request.localOid ||
      record.remote !== request.remote ||
      record.targetBranch !== request.targetBranch
    ) {
      throw new Error('The push source or target changed. Preview again.')
    }
    const { head: currentHead, branch: currentBranch } = await readHead(exec)
    if ((currentHead ?? '') !== record.currentHead || currentBranch !== record.currentBranch) {
      throw new Error('The checked-out branch or HEAD changed. Preview again.')
    }
    const operation = await readOperationInProgress(worktreePath, lockedOptions)
    if (operation) {
      throw new Error(`Finish or abort the ${operation} in progress before pushing.`)
    }
    const localRef = `refs/heads/${await validateBranchName(exec, request.localBranch)}`
    if (!(await gitRefExists(exec, localRef))) {
      throw new Error('The local branch no longer exists. Preview again.')
    }
    if ((await resolveCommit(exec, localRef)) !== record.localOid) {
      throw new Error('The local branch moved. Preview again before pushing.')
    }
    const remote = validateRemoteName(request.remote)
    const endpoints = await readRemoteEndpoints(exec, remote)
    if (endpoints.fetchUrls.length === 0) {
      throw new Error('The selected remote no longer exists.')
    }
    if (endpoints.fingerprint !== record.remoteFingerprint) {
      throw new Error('The remote URL changed since preview. Preview again.')
    }
    if (endpoints.effectivePushUrls.length !== 1) {
      throw new Error('This remote has multiple push URLs. Push was not attempted.')
    }
    const targetBranch = await validateBranchName(exec, request.targetBranch)
    const targetRef = `refs/remotes/${remote}/${targetBranch}`
    const targetOid = (await gitRefExists(exec, targetRef))
      ? await resolveCommit(exec, targetRef)
      : null
    if (targetOid !== record.targetOid) {
      throw new Error('The remote target changed. Preview again before pushing.')
    }
    const pushLocation = endpoints.effectivePushUrls[0]!
    let actualRemoteOid: string | null
    try {
      actualRemoteOid = await readRemoteTargetOid(exec, pushLocation, targetBranch)
    } catch (error) {
      throw new Error(normalizeGitErrorMessage(error, 'push'))
    }
    if (actualRemoteOid !== record.targetOid) {
      throw new Error('The remote target changed since preview. Fetch and preview again.')
    }
    const force = request.forceWithLease === true
    if (force && (!record.targetOid || record.protectedTarget)) {
      throw new Error('Protected branches or missing targets cannot be force pushed.')
    }
    const args = [
      'push',
      ...(force ? [`--force-with-lease=refs/heads/${targetBranch}:${record.targetOid}`] : []),
      ...(request.setUpstream === true ? ['--set-upstream'] : []),
      request.tagMode === 'branch' ? '--follow-tags' : '--no-follow-tags',
      '--end-of-options',
      remote,
      `${localRef}:refs/heads/${targetBranch}`
    ]
    try {
      await runWithGitReadCacheInvalidation(async () => {
        await exec(args)
        if (request.tagMode === 'all') {
          await exec(['push', '--no-follow-tags', '--tags', remote])
        }
      })
    } catch (error) {
      throw new Error(normalizeGitErrorMessage(error, 'push'))
    }
    return {
      pushed: true,
      pushedTags: request.tagMode === 'all' ? (await listTags(exec)).length : 0,
      setUpstream: request.setUpstream === true
    }
  })
}
