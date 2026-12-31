import { canShowRightSidebarForView } from '@/components/right-sidebar/visibility/right-sidebar-visibility'
import type { AppState } from '@/store/types'

/** Why the panel is not on screen now, or null when it is the open bottom tool panel. */
export function pluginPanelNotShownReason(
  state: Pick<
    AppState,
    'activeView' | 'activeWorktreeId' | 'bottomToolTab' | 'bottomToolWorktreeId'
  >,
  tabKey: string
): string | null {
  if (!canShowRightSidebarForView(state.activeView) || !state.activeWorktreeId) {
    return 'Orca is not showing a workspace'
  }
  if (state.bottomToolTab !== tabKey) {
    return state.bottomToolTab === null
      ? 'the bottom tool window is closed'
      : 'the bottom tool window shows another tab'
  }
  return state.bottomToolWorktreeId === state.activeWorktreeId
    ? null
    : 'the bottom tool window belongs to another workspace'
}
