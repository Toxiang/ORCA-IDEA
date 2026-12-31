import { isMainWindow } from '@/lib/workspace/ownership/window-ownership-client'
import type { GlobalSettings } from '../../../../shared/settings/global-settings-types'
import type { TopLevelView } from '../../../../shared/ui-chrome/ui-chrome-types'
import type { UISlice } from '@/store/slices/ui/ui-slice-contract'
import type { AppRailIntroStage } from '@/store/slices/ui/ui-slice-contract-contextual'

/** The workspace list column; rail items that fill it point here with aria-controls. */
export const WORKSPACE_LIST_REGION_ID = 'workspace-list-region'

type AppRailSettingsState = {
  settings: Pick<GlobalSettings, 'experimentalAppRail' | 'appRailAutoHide'> | null
  appRailPreview?: UISlice['appRailPreview']
  appRailIntroStage?: AppRailIntroStage | null
}

/** The rail is on: saved, or shown by the intro's preview without saving the setting. */
export function isAppRailOn(state: AppRailSettingsState): boolean {
  return state.settings?.experimentalAppRail === true || state.appRailIntroStage === 'preview'
}

export function selectAppRailVisible(state: AppRailSettingsState): boolean {
  // Set windows (project and bot) keep a scoped sidebar without the app-wide navigation rail.
  return isMainWindow() && isAppRailOn(state)
}

/** The rail is on but hidden off the left edge; it floats back over the content on hover or keyboard focus. */
export function selectAppRailAutoHide(state: AppRailSettingsState): boolean {
  // Dock the rail for the tour without adding a preference to Keep's settings write.
  const preferences = state.appRailPreview?.preferences ?? state.settings
  return selectAppRailVisible(state) && preferences?.appRailAutoHide === true
}

/** Global destination pages shown in the center while the left sidebar stays available. */
export const APP_RAIL_DESTINATION_IDS = [
  'tasks',
  'automations',
  'artifacts',
  'skills',
  'plugins',
  'mobile'
] as const
export type AppRailDestinationId = (typeof APP_RAIL_DESTINATION_IDS)[number]

type AppRailPageState = AppRailSettingsState & Pick<UISlice, 'activeView'>

/** Global pages no longer hide the workspace list; only the manual sidebar toggle collapses it. */
export function selectRailPageHidesWorkspaceList(_state: AppRailPageState): boolean {
  return false
}

/** Whether the center shows a global destination page rather than the workspace. */
export function selectRailPageActive(state: AppRailPageState): boolean {
  return (
    selectAppRailVisible(state) && APP_RAIL_DESTINATION_IDS.some((id) => id === state.activeView)
  )
}

/** Every main-window view keeps the workspace sidebar; only the manual sidebar toggle collapses it. */
export const showsWorkspaceSidebarForView = (_v: TopLevelView): boolean => true

/** Whether the workspace list is shown: only the saved manual toggle decides. */
export function selectWorkspaceListOpen(
  state: AppRailPageState & Pick<UISlice, 'sidebarOpen'>
): boolean {
  return state.sidebarOpen
}

/** Width occupied by the workspace sidebar. */
export function selectLeftColumnWidth(
  state: AppRailPageState & Pick<UISlice, 'sidebarOpen' | 'sidebarWidth'>
): number {
  return selectWorkspaceListOpen(state) ? state.sidebarWidth : 0
}
