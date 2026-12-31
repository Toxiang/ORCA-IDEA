import { useCallback } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { PanelDragHandleBand } from '../../pane-resize/PaneSplitResizeHandle'
import { PROJECT_COLUMN_MIN_WIDTH, RIGHT_SIDEBAR_MIN_WIDTH } from './right-sidebar-width'

const KEY_STEP_PX = 16
const KEY_BIG_STEP_PX = 64

/** The width a key on the sidebar's resize handle asks for, or null when the key doesn't resize. */
function sidebarKeyboardWidth(
  event: Pick<KeyboardEvent, 'key' | 'shiftKey'>,
  width: number,
  minWidth: number,
  maxWidth: number,
  edge: 'left' | 'right'
): number | null {
  const step = (event.shiftKey ? KEY_BIG_STEP_PX : KEY_STEP_PX) * (edge === 'left' ? 1 : -1)
  const target =
    event.key === 'ArrowLeft'
      ? width + step
      : event.key === 'ArrowRight'
        ? width - step
        : event.key === 'Home'
          ? minWidth
          : event.key === 'End'
            ? maxWidth
            : null
  return target === null ? null : Math.min(maxWidth, Math.max(minWidth, target))
}

/** A pointer drag's draft-width callback that keeps the handle's read-out current; the store commits on release. */
export function useWidthReadout(
  handleRef: React.RefObject<HTMLDivElement | null>
): (width: number) => void {
  return useCallback(
    (width: number) => {
      handleRef.current?.setAttribute('aria-valuenow', String(Math.round(width)))
      handleRef.current?.setAttribute('aria-valuetext', `${Math.round(width)}px`)
    },
    [handleRef]
  )
}

export function SidebarResizeHandle({
  handleRef,
  isResizing,
  width,
  maxWidth,
  edge = 'left',
  onReset,
  onResizeStart,
  onWidthChange
}: {
  handleRef: React.RefObject<HTMLDivElement | null>
  isResizing: boolean
  width: number
  maxWidth: number
  edge?: 'left' | 'right'
  onReset?: () => void
  onResizeStart: (event: React.MouseEvent) => void
  onWidthChange: (width: number) => void
}): React.JSX.Element {
  const t = useTranslate()
  const project = edge === 'right'
  const minWidth = project ? PROJECT_COLUMN_MIN_WIDTH : RIGHT_SIDEBAR_MIN_WIDTH
  return (
    <div
      ref={handleRef}
      data-project-column-resize={project ? '' : undefined}
      className={cn(
        // Why no-drag: the handle's top runs through the titlebar's drag region, which would take the press.
        'panel-drag-handle is-vertical absolute top-0 z-20 h-full cursor-col-resize [-webkit-app-region:no-drag]',
        project ? '-right-1 w-2' : 'is-edge-left left-0 w-1',
        isResizing && 'is-dragging'
      )}
      role="separator"
      tabIndex={0}
      aria-orientation="vertical"
      aria-label={
        project
          ? t('editorPreview.leftSidebar.resizeProject', 'Resize project panel')
          : t('components.paneResize.resizeSidebar', 'Resize sidebar')
      }
      aria-valuemin={minWidth}
      aria-valuemax={Math.round(maxWidth)}
      aria-valuenow={Math.round(width)}
      aria-valuetext={`${Math.round(width)}px`}
      onMouseDown={(event) => {
        if (event.button !== 0) {
          return
        }
        if (event.detail === 2 && onReset) {
          event.preventDefault()
          onReset()
          return
        }
        if (document.activeElement === event.currentTarget) {
          event.currentTarget.blur()
        }
        onResizeStart(event)
      }}
      onKeyDown={(event) => {
        // Modified arrows belong to app and OS shortcuts; a pointer drag in progress owns the width.
        if (isResizing || event.metaKey || event.ctrlKey || event.altKey) {
          return
        }
        const next = sidebarKeyboardWidth(event, width, minWidth, maxWidth, edge)
        if (next === null) {
          return
        }
        event.preventDefault()
        event.stopPropagation()
        if (next !== width) {
          onWidthChange(next)
        }
      }}
    >
      <PanelDragHandleBand />
    </div>
  )
}

export { SidebarResizeHandle as RightSidebarResizeHandle }
