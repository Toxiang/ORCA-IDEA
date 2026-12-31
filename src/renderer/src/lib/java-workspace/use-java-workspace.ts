import { useEffect, useSyncExternalStore } from 'react'
import { useActiveWorktree } from '@/store/workspaces/selection/use-selected-worktree'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { workspaceFileRoot } from '@/lib/files/search/workspace-file-root'
import { useRepoById } from '@/store/repos/use-repository-catalog'
import { subscribeJavaNavigationStatus } from '../editor/navigation/java-navigation-status'
import { javaWorkspace } from './workspace-state'
import type { JavaWorkspaceView } from '../../../../shared/java-navigation/java-workspace'
export type * from '../../../../shared/java-navigation/java-workspace'

export function useJavaWorkspace(): JavaWorkspaceView {
  const worktree = useActiveWorktree()
  const repo = useRepoById(worktree?.repoId ?? null)
  const host = useAppStoreKey('activeWorkspaceExecutionHostId')
  const root = workspaceFileRoot(worktree) ?? ''
  const supported =
    !!root &&
    !!window.api?.javaNavigation?.inspect &&
    (!host || host === 'local') &&
    (!worktree?.hostId || worktree.hostId === 'local') &&
    !worktree?.runtimeOwnerEnvironmentId &&
    !repo?.connectionId
  const state = javaWorkspace(worktree?.id ?? '', root, supported)
  useEffect(() => {
    state.load()
    return subscribeJavaNavigationStatus(state.syncStatus)
  }, [state])
  return useSyncExternalStore(state.subscribe, state.read)
}
