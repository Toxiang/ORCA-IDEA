import type { ActivityBarPosition } from '../../../../../shared/ui-chrome/ui-chrome-types'
import { selectLeftColumnWidth } from '@/components/app-rail/app-rail-layout'
import type { AppState } from '@/store/types'

export const RIGHT_SIDEBAR_MIN_WIDTH = 220
/** Kept for the chat, terminal or editor between the two sidebars. */
export const RIGHT_SIDEBAR_MIN_NON_SIDEBAR_AREA = 320
export const RIGHT_SIDEBAR_ABSOLUTE_FALLBACK_MAX_WIDTH = 2000
/** The activity bar beside the panel when it sits on the side. */
export const RIGHT_SIDEBAR_SIDE_ACTIVITY_BAR_WIDTH = 40

export const PROJECT_COLUMN_STATE_KEYS = [
  'activeView',
  'activityBarPosition',
  'leftSidebarView',
  'sidebarOpen',
  'sidebarWidth'
] as const

export const PROJECT_COLUMN_WIDTH = 280
export const PROJECT_COLUMN_MIN_WIDTH = 200
export const PROJECT_COLUMN_MAX_WIDTH = 600
export const JAVA_TOOL_RAIL_WIDTH = 36

export function minimumJavaDockWidth(panelOpen: boolean): number {
  return JAVA_TOOL_RAIL_WIDTH + (panelOpen ? RIGHT_SIDEBAR_MIN_WIDTH : 0)
}

export function selectProjectColumnLayout(
  state: Pick<AppState, (typeof PROJECT_COLUMN_STATE_KEYS)[number]>,
  windowWidth: number | null,
  preferredWidth = PROJECT_COLUMN_WIDTH,
  reservedRightWidth = 0
): { width: number; docked: boolean; maxWidth: number } {
  if (
    state.activeView !== 'terminal' ||
    !state.sidebarOpen ||
    state.leftSidebarView === 'workspaces'
  ) {
    return { width: 0, docked: false, maxWidth: 0 }
  }
  const available = (windowWidth ?? Infinity) - state.sidebarWidth
  const space = available - reservedRightWidth
  const dockedLimit = space - RIGHT_SIDEBAR_MIN_NON_SIDEBAR_AREA
  const docked = dockedLimit >= PROJECT_COLUMN_MIN_WIDTH
  // The floating tree lives inside the editor slot, which a right tool can shrink to 320px.
  const overlayLimit =
    reservedRightWidth > JAVA_TOOL_RAIL_WIDTH
      ? Math.min(space, RIGHT_SIDEBAR_MIN_NON_SIDEBAR_AREA)
      : space
  const maxWidth = Math.max(
    0,
    Math.min(PROJECT_COLUMN_MAX_WIDTH, docked ? dockedLimit : overlayLimit)
  )
  return { width: Math.min(preferredWidth, maxWidth), docked, maxWidth }
}

/** `occupiedWidth` is what else takes window width: the left column and a side activity bar. */
export function computeMaxRightSidebarPanelWidth(
  windowWidth: number | null | undefined,
  occupiedWidth: number
): number {
  if (typeof windowWidth !== 'number' || !Number.isFinite(windowWidth)) {
    return RIGHT_SIDEBAR_ABSOLUTE_FALLBACK_MAX_WIDTH
  }

  return Math.max(
    RIGHT_SIDEBAR_MIN_WIDTH,
    windowWidth - RIGHT_SIDEBAR_MIN_NON_SIDEBAR_AREA - occupiedWidth
  )
}

export function clampRightSidebarPanelWidth(
  width: number,
  windowWidth: number | null | undefined,
  occupiedWidth: number
): number {
  return Math.min(
    computeMaxRightSidebarPanelWidth(windowWidth, occupiedWidth),
    Math.max(RIGHT_SIDEBAR_MIN_WIDTH, width)
  )
}

export function selectRightSidebarActivityBarWidth(state: {
  activityBarPosition: ActivityBarPosition
}): number {
  return state.activityBarPosition === 'side' ? RIGHT_SIDEBAR_SIDE_ACTIVITY_BAR_WIDTH : 0
}

/** Window width the panel cannot take: its side activity bar plus the left column. */
export function selectRightSidebarOccupiedWidth(
  state: Parameters<typeof selectLeftColumnWidth>[0] & { activityBarPosition: ActivityBarPosition }
): number {
  return selectRightSidebarActivityBarWidth(state) + selectLeftColumnWidth(state)
}
