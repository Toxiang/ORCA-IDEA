import { ipcMain } from 'electron'
import type { IpcHandleRegistrar } from '../../lazy-ipc-handle-group'
import type { FilesystemHandlerContext } from '../filesystem-handler-context'
import { requireReachableGitRoute } from '../../../providers/execution-host-provider-dispatch'
import { resolveRegisteredWorktreePath } from '../../worktrees/removal/registered-worktree-roots-cache'
import { getLocalGitOptionsForRegisteredWorktree } from '../../worktrees/local-worktree-runtime-options'
import type { GitRuntimeOptions } from '../../../git/command-runner/git-runtime-options'
import {
  compareGitRef,
  executeGitPull,
  executeGitPush,
  getGitCommitPreview,
  getGitIdeContext,
  getGitPullPreview,
  getGitPushPreview,
  mutateGitRemotes,
  runGitBranchOperation
} from '../../../git/ide-sync/git-ide-sync'
import type {
  GitBranchOpRequest,
  GitIdeCommitPreviewRequest,
  GitIdeCompareRefRequest,
  GitPullExecuteRequest,
  GitPullPreviewRequest,
  GitPushExecuteRequest,
  GitPushPreviewRequest,
  GitRemoteMutationRequest
} from '../../../../shared/git/ide-sync/git-ide-sync-types'

type LocalArgs = {
  worktreePath: string
  worktreeId?: string
  connectionId?: unknown
}

export function registerGitIdeSyncHandlers(
  context: FilesystemHandlerContext,
  ipc: IpcHandleRegistrar = ipcMain
): void {
  const { store } = context
  const local = async (args: LocalArgs): Promise<{ path: string; options: GitRuntimeOptions }> => {
    if (args.connectionId) {
      throw new Error('These Git actions are available for local desktop workspaces only.')
    }
    requireReachableGitRoute('local')
    const path = await resolveRegisteredWorktreePath(args.worktreePath, store)
    return {
      path,
      options: getLocalGitOptionsForRegisteredWorktree(store, args.worktreePath, path)
    }
  }

  ipc.handle('git:ideContext', async (_event, args: LocalArgs) => {
    const { path, options } = await local(args)
    return getGitIdeContext(path, options)
  })

  ipc.handle('git:idePullPreview', async (_event, args: GitPullPreviewRequest) => {
    const { path, options } = await local(args)
    return getGitPullPreview(path, args, options)
  })

  ipc.handle('git:idePull', async (_event, args: GitPullExecuteRequest) => {
    const { path, options } = await local(args)
    await executeGitPull(path, args, options)
  })

  ipc.handle('git:idePushPreview', async (_event, args: GitPushPreviewRequest) => {
    const { path, options } = await local(args)
    return getGitPushPreview(path, args, options)
  })

  ipc.handle('git:idePush', async (_event, args: GitPushExecuteRequest) => {
    const { path, options } = await local(args)
    return executeGitPush(path, args, options)
  })

  ipc.handle('git:ideCommitPreview', async (_event, args: GitIdeCommitPreviewRequest) => {
    const { path, options } = await local(args)
    return getGitCommitPreview(path, args.commitOid, options)
  })

  ipc.handle('git:ideRemoteMutation', async (_event, args: GitRemoteMutationRequest) => {
    const { path, options } = await local(args)
    return mutateGitRemotes(path, args, options)
  })

  ipc.handle('git:ideCompareRef', async (_event, args: GitIdeCompareRefRequest) => {
    const { path, options } = await local(args)
    return compareGitRef(path, args.ref, options)
  })

  ipc.handle('git:ideBranchOp', async (_event, args: GitBranchOpRequest) => {
    const { path, options } = await local(args)
    return runGitBranchOperation(path, args, options)
  })
}
