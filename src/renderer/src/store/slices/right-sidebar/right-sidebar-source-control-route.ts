import type { EditorGet, EditorSet } from '../editor/types/editor-set-get'
import { physicalWorkspaceOf } from '../../../../../shared/workspace/identity/person-workspace-key'
import { parseWorkspaceKey } from '../../../../../shared/workspace/identity/workspace-scope'
import { isBottomToolTab } from './right-sidebar-contextual-state'

export function openSourceControlDestination(set: EditorSet, get: EditorGet): void {
  const state = get()
  const id = state.activeWorktreeId
  const physical = id ? physicalWorkspaceOf(id) : null
  const isFolderWorkspace = parseWorkspaceKey(physical ?? '')?.type === 'folder'
  if (isFolderWorkspace) {
    set({
      rightSidebarOpen: false,
      bottomToolTab: 'folder-source-control',
      bottomToolWorktreeId: id,
      bottomToolRatio: state.bottomToolRatio
    })
    return
  }
  set({
    leftSidebarView: 'commit' as const,
    sidebarOpen: true,
    rightSidebarOpen: false,
    ...(state.bottomToolTab === undefined || isBottomToolTab(state.bottomToolTab)
      ? { bottomToolTab: null, bottomToolWorktreeId: null }
      : {})
  })
}
