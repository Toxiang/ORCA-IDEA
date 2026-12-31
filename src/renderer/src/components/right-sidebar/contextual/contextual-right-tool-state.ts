import { useAppStoreFields, useAppStoreKey } from '@/store/use-app-store-keys'
import { useJavaWorkspace } from '@/lib/java-workspace/use-java-workspace'
import { supportsMavenToolWindows } from '@/components/java-workspace/maven-tool-window-support'
import { physicalWorkspaceOf } from '../../../../../shared/workspace/identity/person-workspace-key'
import { canShowRightSidebarForView } from '../visibility/right-sidebar-visibility'
import { selectWorktreeCreationSurfaceShown } from '@/lib/workspace/creation/worktree-creation-surface'
import { useBotForWorkspace, useBotGroupForWorkspace } from '@/components/bots/bot-workspace'
import { isBotWindow } from '@/lib/workspace/ownership/window-ownership-identity'
import { findKnownWorktreeById } from '@/store/slices/worktrees/listing/detected-worktree-meta'
import type { ProjectToolTab } from '../../../../../shared/ui-chrome/ui-chrome-types'

export type ContextualRightToolMode = 'none' | 'java' | 'bot'

export type ContextualRightToolState = {
  mode: ContextualRightToolMode
  activeJavaTab: ProjectToolTab | null
}

export function useContextualRightToolState(): ContextualRightToolState {
  const activeView = useAppStoreKey('activeView')
  const activeWorktreeId = useAppStoreKey('activeWorktreeId')
  const rightSidebarOpen = useAppStoreKey('rightSidebarOpen')
  const projectToolTab = useAppStoreKey('projectToolTab')
  const projectToolWorktreeId = useAppStoreKey('projectToolWorktreeId')
  const projectToolOpen = useAppStoreKey('projectToolOpen')
  const creatingWorktree = useAppStoreFields(
    ['activeView', 'activePendingCreationId', 'pendingWorktreeCreations'],
    selectWorktreeCreationSurfaceShown
  )
  const java = useJavaWorkspace()
  const activeWorktree = useAppStoreFields(
    [
      'worktreesByRepo',
      'folderWorkspaces',
      'repos',
      'projectGroups',
      'detectedWorktreesByRepo',
      'floatingWorkspacePath'
    ],
    (state) => (activeWorktreeId ? (findKnownWorktreeById(state, activeWorktreeId) ?? null) : null)
  )
  const physical = activeWorktreeId ? physicalWorkspaceOf(activeWorktreeId) : null
  const isFolderWorkspace = physical?.startsWith('folder:') ?? false
  const bot = useBotForWorkspace(activeWorktreeId)
  const group = useBotGroupForWorkspace(isFolderWorkspace ? physical : null)
  const visibleView = canShowRightSidebarForView(activeView) && !creatingWorktree
  const isJavaContext =
    visibleView &&
    activeWorktreeId !== null &&
    activeWorktree !== null &&
    !bot &&
    !group &&
    supportsMavenToolWindows() &&
    java.supported &&
    java.config.mode === 'java' &&
    java.worktreeId === activeWorktreeId
  if (isJavaContext) {
    const activeJavaTab =
      projectToolOpen && projectToolTab !== null && projectToolWorktreeId === activeWorktreeId
        ? projectToolTab
        : null
    return { mode: 'java', activeJavaTab }
  }
  const isBotDedicatedView =
    activeWorktreeId !== null &&
    (bot !== null || group !== null || isBotWindow()) &&
    visibleView &&
    rightSidebarOpen
  if (isBotDedicatedView) {
    return { mode: 'bot', activeJavaTab: null }
  }
  return { mode: 'none', activeJavaTab: null }
}

export function useContextualRightDockPresent(): boolean {
  const state = useContextualRightToolState()
  return state.mode !== 'none'
}
