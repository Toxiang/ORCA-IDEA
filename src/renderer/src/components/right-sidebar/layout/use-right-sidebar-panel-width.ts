import { useAppStore } from '@/store/index'
import { useAppStoreFields, useAppStoreKey } from '@/store/use-app-store-keys'
import { usePluginViewCaptureStore } from '@/store/plugins/capture/plugin-view-capture'
import {
  clampRightSidebarPanelWidth,
  computeMaxRightSidebarPanelWidth,
  PROJECT_COLUMN_STATE_KEYS,
  selectProjectColumnLayout,
  selectRightSidebarActivityBarWidth,
  selectRightSidebarOccupiedWidth
} from './right-sidebar-width'
import { useWindowWidth } from './use-window-width'
import { useProjectColumnWidth } from './use-project-column-width'

/** The widest the panel may be now, and the width to draw. The saved width is not changed. */
export function useRightSidebarPanelWidth(): { maxWidth: number; renderedWidth: number } {
  const windowWidth = useWindowWidth()
  const preferredProjectWidth = useProjectColumnWidth(true)
  const savedWidth = useAppStoreKey('rightSidebarWidth')
  // `orca plugin shot --width` sizes the panel for one capture, so it may cover the left column.
  const captureWidth = usePluginViewCaptureStore((s) => s.panelWidth)
  const occupiedWidth = useAppStore(
    captureWidth === null ? selectRightSidebarOccupiedWidth : selectRightSidebarActivityBarWidth
  )
  const projectWidth = useAppStoreFields(PROJECT_COLUMN_STATE_KEYS, (state) => {
    const { width, docked } = selectProjectColumnLayout(state, windowWidth, preferredProjectWidth)
    return docked && captureWidth === null ? width : 0
  })
  const unavailableWidth = occupiedWidth + projectWidth
  return {
    maxWidth: computeMaxRightSidebarPanelWidth(windowWidth, unavailableWidth),
    renderedWidth: clampRightSidebarPanelWidth(
      captureWidth ?? savedWidth,
      windowWidth,
      unavailableWidth
    )
  }
}
