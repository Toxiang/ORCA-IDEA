import { isWebClientLocation } from '@/app-shell/platform/web-client-location'
import { useAppStore } from '@/store/index'
import { appStoreActions } from '@/store/actions'
import { isMainWindow } from './ownership/window-ownership-identity'
import { isBottomToolGroupId } from '../../../../shared/workspace-layout/tab-groups/bottom-tool-layout'
import { isPersonWorkspaceKey } from '../../../../shared/workspace/identity/person-workspace-key'
import { FLOATING_TERMINAL_WORKTREE_ID } from '../../../../shared/workspace/identity/floating-workspace-id'

export function supportsBottomTools(worktreeId: string): boolean {
  return (
    isMainWindow() &&
    !isWebClientLocation() &&
    worktreeId !== FLOATING_TERMINAL_WORKTREE_ID &&
    !isPersonWorkspaceKey(worktreeId)
  )
}

export function ensureBottomToolGroup(worktreeId: string): string | undefined {
  const state = useAppStore.getState()
  if (state.activeWorktreeId !== worktreeId || !supportsBottomTools(worktreeId)) {
    return undefined
  }
  const groups = state.groupsByWorktree?.[worktreeId] ?? []
  const toolGroup = groups.find((group) => isBottomToolGroupId(group.id))
  if (toolGroup) {
    return toolGroup.id
  }
  const sourceGroup = groups[0]
  if (!sourceGroup) {
    return undefined
  }
  return (
    appStoreActions.createEmptySplitGroup(worktreeId, sourceGroup.id, 'down', {
      activate: false,
      bottomTools: true
    }) ?? undefined
  )
}
