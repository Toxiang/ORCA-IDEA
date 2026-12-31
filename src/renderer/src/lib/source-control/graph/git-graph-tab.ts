import { resolveOwnerOfRoute } from '../../workspace/ownership/resolve-owner'
import { useMemo } from 'react'
import { useShallow } from '@/store/shallow'
import { captureWorktreeOperationGenerationSnapshot } from '../../workspace/ownership/worktree-operation-generation'
import { useAppStore } from '@/store/index'
import {
  sourceControlTabRouteConflicts,
  sourceControlTabScope,
  type SourceControlTabState
} from '../source-control-tab-scope'
import {
  selectDetectedWorktreesByRepo,
  selectFolderWorkspaces,
  selectWorktreesByRepo
} from '@/store/workspaces/catalog/workspace-record-fields'
import { openWorkspaceEditorItem } from '@/store/slices/editor/tabs/workspace-editor-item'
import { runtimeTargetForOwnerEnvironment } from '@/runtime/rpc/targets/runtime-client-target'
import { translate } from '@/i18n/i18n'
import type { Translate } from '@/i18n/use-translate'
import { GIT_GRAPH_TAB_CAPABILITY } from '../../../../../shared/source-control/runtime/git-graph-capabilities'
import { readCachedRuntimeEnvironmentCapability } from '@/runtime/rpc/compatibility/runtime-compatibility-cache'
import { runtimeEnvironmentSupportsCapability } from '@/runtime/rpc/compatibility/runtime-capability-proof'
import { ensureBottomToolGroup, supportsBottomTools } from '@/lib/workspace/bottom-tool-group'
import { pendingEmptyGroupCreation } from '@/runtime/workspace-layout/commands/empty-group-layout-owner'
import {
  applyTabDropAsToday,
  dropTabThroughLayoutOwner
} from '@/runtime/workspace-layout/commands/tab-group-layout-owner-commands'
import { appStoreActions } from '@/store/actions'
import {
  getSshTargetIdForExecutionHost,
  type ExecutionHostId
} from '../../../../../shared/execution-host/execution-host'

export function gitGraphScopeInputs(state: ReturnType<typeof useAppStore.getState>) {
  return {
    repos: state.repos,
    worktreesByRepo: selectWorktreesByRepo(state),
    detectedWorktreesByRepo: selectDetectedWorktreesByRepo(state),
    folderWorkspaces: selectFolderWorkspaces(state),
    projectGroups: state.projectGroups,
    settings: state.settings,
    runtimeEnvironments: state.runtimeEnvironments,
    runtimeEnvironmentCatalogHydrated: state.runtimeEnvironmentCatalogHydrated,
    removedRuntimeEnvironmentIds: state.removedRuntimeEnvironmentIds,
    restoredRuntimeHostIdByWorkspaceSessionKey: state.restoredRuntimeHostIdByWorkspaceSessionKey,
    activeWorktreeId: state.activeWorktreeId,
    activeWorkspaceExecutionHostId: state.activeWorkspaceExecutionHostId
  }
}

export function useGitGraphScope(worktreeId: string, executionHostId?: ExecutionHostId) {
  const inputs = useAppStore(useShallow(gitGraphScopeInputs))
  return useMemo(
    () => gitGraphScope(worktreeId, inputs, executionHostId),
    [worktreeId, inputs, executionHostId]
  )
}

export function gitGraphScope(
  worktreeId: string,
  state: SourceControlTabState = useAppStore.getState(),
  executionHostId?: ExecutionHostId
) {
  const scope = sourceControlTabScope(state, worktreeId, executionHostId)
  if (!scope) {
    return null
  }
  const { worktree, route } = scope
  const owner = resolveOwnerOfRoute(state, worktreeId, route)
  if (owner.kind !== 'resolved') {
    return null
  }
  return {
    worktree,
    route,
    isTwin: scope.isTwin,
    connectionId: getSshTargetIdForExecutionHost(owner.owner.at),
    target: runtimeTargetForOwnerEnvironment(route.runtimeEnvironmentId)
  }
}

export function gitGraphSupport(
  worktreeId: string,
  executionHostId?: ExecutionHostId
): boolean | null {
  const scope = gitGraphScope(worktreeId, useAppStore.getState(), executionHostId)
  if (!scope) {
    return null
  }
  return scope.target.kind === 'local'
    ? true
    : readCachedRuntimeEnvironmentCapability(scope.target.environmentId, GIT_GRAPH_TAB_CAPABILITY)
}

export async function probeGitGraphSupport(
  worktreeId: string,
  executionHostId?: ExecutionHostId
): Promise<boolean | null> {
  const scope = gitGraphScope(worktreeId, useAppStore.getState(), executionHostId)
  if (!scope) {
    return null
  }
  return scope.target.kind === 'local'
    ? true
    : runtimeEnvironmentSupportsCapability(scope.target.environmentId, GIT_GRAPH_TAB_CAPABILITY)
}

export function gitGraphUpdateMessage(
  worktreeId: string,
  t: Translate = translate,
  executionHostId?: ExecutionHostId
): string {
  const scope = gitGraphScope(worktreeId, useAppStore.getState(), executionHostId)
  const state = useAppStore.getState()
  const environmentId =
    scope?.target.kind === 'environment' ? scope.target.environmentId : undefined
  const environment =
    scope?.target.kind === 'environment'
      ? state.runtimeEnvironments?.find((entry) => entry.id === environmentId)
      : undefined
  return t('gitGraph.updateHost', 'Update Orca on {{host}} to open the Git Graph', {
    host: environment?.name ?? scope?.route.executionHostId ?? ''
  })
}

export async function openGitGraph(
  worktreeId: string,
  // Lazy so a split is created only when a new tab actually opens.
  resolveTargetGroupId?: () => string | undefined,
  /** The workspace showing the tab, e.g. a folder workspace whose repo card owns this worktree. */
  placementWorkspaceId: string = worktreeId,
  executionHostId?: ExecutionHostId
): Promise<void> {
  const initial = useAppStore.getState()
  const dockInActiveWorkspace =
    initial.activeWorktreeId === placementWorkspaceId &&
    worktreeId === placementWorkspaceId &&
    supportsBottomTools(placementWorkspaceId)
  const supported = await probeGitGraphSupport(worktreeId, executionHostId)
  if (!supported) {
    return
  }
  const scope = gitGraphScope(worktreeId, useAppStore.getState(), executionHostId)
  if (!scope) {
    return
  }
  const state = useAppStore.getState()
  if (
    dockInActiveWorkspace &&
    (state.activeWorktreeId !== placementWorkspaceId ||
      state.activeWorkspaceExecutionHostId !== initial.activeWorkspaceExecutionHostId)
  ) {
    return
  }
  const id = `${worktreeId}::git-graph`
  const label = translate('gitGraph.title', 'Git Graph')
  const targetGroup = () =>
    resolveTargetGroupId?.() ??
    (dockInActiveWorkspace ? ensureBottomToolGroup(placementWorkspaceId) : undefined)
  const existing = state.openFiles.find((file) => file.id === id)
  if (existing) {
    if (sourceControlTabRouteConflicts(existing, scope)) {
      return
    }
    const placedTab = state.unifiedTabsByWorktree?.[placementWorkspaceId]?.find(
      (tab) => tab.contentType === 'git-graph' && tab.entityId === id
    )
    const targetGroupId = placedTab
      ? dockInActiveWorkspace && !resolveTargetGroupId
        ? ensureBottomToolGroup(placementWorkspaceId)
        : undefined
      : targetGroup()
    if (placedTab && targetGroupId && placedTab.groupId !== targetGroupId) {
      await pendingEmptyGroupCreation(placementWorkspaceId, targetGroupId)
      if (useAppStore.getState().activeWorktreeId !== placementWorkspaceId) {
        appStoreActions.closeEmptyGroup(placementWorkspaceId, targetGroupId)
        return
      }
      const move = { kind: 'move', tabId: placedTab.id, groupId: targetGroupId } as const
      if (!dropTabThroughLayoutOwner(placementWorkspaceId, move)) {
        applyTabDropAsToday(placementWorkspaceId, move)
      }
      return
    }
    // Why: the resolver may create the split group, so read state after it runs.
    openWorkspaceEditorItem(
      useAppStore.getState(),
      id,
      placementWorkspaceId,
      label,
      'git-graph',
      undefined,
      targetGroupId
    )
    return
  }
  state.openFile(
    {
      filePath: id,
      relativePath: label,
      worktreeId,
      runtimeEnvironmentId: scope.route.runtimeEnvironmentId,
      language: 'plaintext',
      operationProvenance: {
        generation: captureWorktreeOperationGenerationSnapshot(scope.route),
        ownershipProjection: 'explicit'
      },
      mode: 'git-graph'
    },
    { reopenId: id, preview: false, targetGroupId: targetGroup(), placementWorkspaceId }
  )
}
