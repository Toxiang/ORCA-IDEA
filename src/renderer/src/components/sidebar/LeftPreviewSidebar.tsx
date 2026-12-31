import { useLayoutEffect, useRef } from 'react'
import { useAppStoreFields, useAppStoreKey } from '@/store/use-app-store-keys'
import { useShallow } from '@/store/shallow'
import { SYNC_FIT_PANES_EVENT } from '@/constants/terminal'
import { useWindowWidth } from '@/components/right-sidebar/layout/use-window-width'
import { useSidebarResize } from '@/hooks/useSidebarResize'
import { useContextualRightToolState } from '@/components/right-sidebar/contextual/contextual-right-tool-state'
import {
  SidebarResizeHandle,
  useWidthReadout
} from '@/components/right-sidebar/layout/right-sidebar-resize-handle'
import {
  useProjectColumnWidth,
  setProjectColumnDraft,
  saveProjectColumnWidth
} from '@/components/right-sidebar/layout/use-project-column-width'
import {
  minimumJavaDockWidth,
  PROJECT_COLUMN_MIN_WIDTH,
  PROJECT_COLUMN_WIDTH,
  PROJECT_COLUMN_STATE_KEYS,
  selectProjectColumnLayout
} from '@/components/right-sidebar/layout/right-sidebar-width'
import type { LeftSidebarStyleVariables } from '@/app-shell/appearance/left-sidebar-appearance'
import { LeftCommitSidebar } from './LeftCommitSidebar'
import { LeftProjectSidebar } from './LeftProjectSidebar'

export function LeftPreviewSidebar({
  style
}: {
  style?: LeftSidebarStyleVariables
}): React.JSX.Element | null {
  const view = useAppStoreKey('leftSidebarView')
  const windowWidth = useWindowWidth()
  const preferredWidth = useProjectColumnWidth()
  const { mode, activeJavaTab } = useContextualRightToolState()
  const reservedWidth = mode === 'java' ? minimumJavaDockWidth(activeJavaTab !== null) : 0
  const { width, docked, maxWidth } = useAppStoreFields(
    PROJECT_COLUMN_STATE_KEYS,
    useShallow((state) =>
      selectProjectColumnLayout(state, windowWidth, preferredWidth, reservedWidth)
    )
  )
  useLayoutEffect(() => {
    window.dispatchEvent(new CustomEvent(SYNC_FIT_PANES_EVENT))
  }, [docked, width])
  if (width === 0) {
    return null
  }
  return (
    <ResizableProjectColumn width={width} maxWidth={maxWidth} docked={docked} style={style}>
      {view === 'commit' ? <LeftCommitSidebar /> : <LeftProjectSidebar />}
    </ResizableProjectColumn>
  )
}

function ResizableProjectColumn({
  width,
  maxWidth,
  docked,
  style,
  children
}: {
  width: number
  maxWidth: number
  docked: boolean
  style?: LeftSidebarStyleVariables
  children: React.ReactNode
}): React.JSX.Element {
  const handleRef = useRef<HTMLDivElement>(null)
  const announceWidth = useWidthReadout(handleRef)
  const dragging = useRef(false)
  useLayoutEffect(() => () => setProjectColumnDraft(null), [])
  const { containerRef, isResizing, onResizeStart } = useSidebarResize<HTMLDivElement>({
    isOpen: true,
    width,
    minWidth: PROJECT_COLUMN_MIN_WIDTH,
    maxWidth,
    deltaSign: 1,
    setWidth: saveProjectColumnWidth,
    onDraftWidthChange: (draft) => {
      announceWidth(draft)
      if (dragging.current) {
        setProjectColumnDraft(draft)
      }
    },
    onResizeEnd: () => {
      dragging.current = false
      setProjectColumnDraft(null)
    }
  })
  return (
    <div className={docked ? 'relative min-h-0 shrink-0' : 'relative min-h-0 w-0 shrink-0'}>
      <div
        ref={containerRef}
        className={docked ? 'relative h-full' : 'absolute inset-y-0 left-0 z-20 shadow-lg'}
      >
        <aside
          data-workspace-project-column=""
          data-docked={docked}
          className="flex h-full min-h-0 w-full flex-col overflow-hidden border-x border-worktree-sidebar-border bg-worktree-sidebar"
          style={style}
        >
          {children}
        </aside>
        {maxWidth > PROJECT_COLUMN_MIN_WIDTH ? (
          <SidebarResizeHandle
            handleRef={handleRef}
            edge="right"
            width={width}
            maxWidth={maxWidth}
            isResizing={isResizing}
            onResizeStart={(event) => {
              dragging.current = true
              onResizeStart(event)
            }}
            onWidthChange={saveProjectColumnWidth}
            onReset={() => saveProjectColumnWidth(PROJECT_COLUMN_WIDTH)}
          />
        ) : null}
      </div>
    </div>
  )
}
