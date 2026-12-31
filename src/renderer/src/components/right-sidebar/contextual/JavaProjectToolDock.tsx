import { useRef } from 'react'
import { Database, PanelRightClose } from 'lucide-react'
import { Maven } from '@/assets/idea-actions/java'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStoreFields, useAppStoreKey } from '@/store/use-app-store-keys'
import { appStoreActions } from '@/store/actions'
import { useShallow } from '@/store/shallow'
import { useWindowWidth } from '@/components/right-sidebar/layout/use-window-width'
import { useProjectColumnWidth } from '@/components/right-sidebar/layout/use-project-column-width'
import {
  computeMaxRightSidebarPanelWidth,
  JAVA_TOOL_RAIL_WIDTH,
  minimumJavaDockWidth,
  PROJECT_COLUMN_STATE_KEYS,
  RIGHT_SIDEBAR_MIN_WIDTH,
  selectProjectColumnLayout
} from '@/components/right-sidebar/layout/right-sidebar-width'
import {
  RightSidebarResizeHandle,
  useWidthReadout
} from '@/components/right-sidebar/layout/right-sidebar-resize-handle'
import { useSidebarResize } from '@/hooks/useSidebarResize'
import { lazyWithPreload as lazy } from '@/app-shell/startup/lazy-with-retry'
import { rightSidebarPanelLoaders } from '@/components/right-sidebar/right-sidebar-panel-loaders'
import { RightSidebarPanelLoadingState } from '@/components/right-sidebar/RightSidebarPanelLoadingState'
import type { ProjectToolTab } from '../../../../../shared/ui-chrome/ui-chrome-types'

const MavenPanel = lazy(rightSidebarPanelLoaders.maven)
const DatabasePanel = lazy(rightSidebarPanelLoaders.database)

const MIN_TOOL_WIDTH = RIGHT_SIDEBAR_MIN_WIDTH

export function JavaProjectToolDock({
  activeTab
}: {
  activeTab: ProjectToolTab | null
}): React.JSX.Element {
  const t = useTranslate()
  const savedWidth = useAppStoreKey('rightSidebarWidth')
  const windowWidth = useWindowWidth()
  const preferredProjectWidth = useProjectColumnWidth(true)
  const toggleProjectTool = appStoreActions.toggleProjectTool
  const collapseProjectTool = appStoreActions.collapseProjectTool
  const setRightSidebarWidth = appStoreActions.setRightSidebarWidth
  const renderedTab = activeTab
  const handleRef = useRef<HTMLDivElement | null>(null)
  const announceDraftWidth = useWidthReadout(handleRef)
  const { leftColumnWidth, projectColumnWidth } = useAppStoreFields(
    PROJECT_COLUMN_STATE_KEYS,
    useShallow((state) => {
      const project = selectProjectColumnLayout(
        state,
        windowWidth,
        preferredProjectWidth,
        minimumJavaDockWidth(activeTab !== null)
      )
      return {
        leftColumnWidth: state.sidebarOpen ? state.sidebarWidth : 0,
        projectColumnWidth: project.docked ? project.width : 0
      }
    })
  )
  const maxWidth = Math.min(
    560,
    computeMaxRightSidebarPanelWidth(
      windowWidth,
      leftColumnWidth + projectColumnWidth + JAVA_TOOL_RAIL_WIDTH
    )
  )
  const renderedWidth = Math.min(maxWidth, Math.max(MIN_TOOL_WIDTH, savedWidth))
  const { containerRef, isResizing, onResizeStart } = useSidebarResize<HTMLDivElement>({
    isOpen: activeTab !== null,
    width: renderedWidth,
    minWidth: MIN_TOOL_WIDTH,
    maxWidth,
    deltaSign: -1,
    setWidth: setRightSidebarWidth,
    onDraftWidthChange: announceDraftWidth
  })
  const mavenLabel = t('javaWorkspace.projectTool.maven', 'Maven tool window')
  const databaseLabel = t('javaWorkspace.projectTool.database', 'Database tool window')
  const collapseLabel = t('javaWorkspace.projectTool.collapse', 'Collapse tool window')
  const items = [
    { id: 'maven' as const, icon: Maven, label: mavenLabel, title: 'Maven' },
    {
      id: 'database' as const,
      icon: Database,
      label: databaseLabel,
      title: t('database.title', 'Database')
    }
  ]
  const activeItem = items.find((item) => item.id === renderedTab)
  return (
    <div
      data-java-project-tool-dock=""
      data-right-sidebar-open=""
      className="relative flex h-full min-h-0 shrink-0 items-stretch"
    >
      {renderedTab && activeItem ? (
        <div
          ref={containerRef}
          data-java-project-tool-window={renderedTab}
          className="relative flex min-h-0 shrink-0 flex-col overflow-hidden border-l border-sidebar-border bg-sidebar"
        >
          {activeTab ? (
            <RightSidebarResizeHandle
              handleRef={handleRef}
              isResizing={isResizing}
              width={renderedWidth}
              maxWidth={maxWidth}
              onResizeStart={onResizeStart}
              onWidthChange={setRightSidebarWidth}
            />
          ) : null}
          <div className="flex h-8 min-h-8 shrink-0 items-center gap-1 border-b border-sidebar-border px-2">
            <button
              type="button"
              data-java-project-tool-title=""
              className="flex min-w-0 flex-1 items-center gap-1.5 rounded-sm px-1 py-0.5 text-start text-xs font-medium text-foreground outline-none hover:bg-accent focus-visible:ring-1 focus-visible:ring-ring"
              title={collapseLabel}
              aria-label={collapseLabel}
              onClick={() => collapseProjectTool()}
            >
              <activeItem.icon className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
              <span className="truncate">{activeItem.title}</span>
            </button>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  data-java-project-tool-collapse=""
                  aria-label={collapseLabel}
                  onClick={() => collapseProjectTool()}
                >
                  <PanelRightClose className="size-3.5" aria-hidden />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="bottom" sideOffset={6}>
                {collapseLabel}
              </TooltipContent>
            </Tooltip>
          </div>
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
            {renderedTab === 'maven' ? (
              <MavenPanel.WithFallback
                fallback={<RightSidebarPanelLoadingState tab="maven" title="Maven" />}
              />
            ) : (
              <DatabasePanel.WithFallback
                fallback={
                  <RightSidebarPanelLoadingState
                    tab="database"
                    title={t('database.title', 'Database')}
                  />
                }
              />
            )}
          </div>
        </div>
      ) : null}
      <div
        data-java-project-tool-rail=""
        className="flex w-9 min-w-9 shrink-0 flex-col items-center gap-2 border-l border-sidebar-border bg-app-canvas py-2"
      >
        {items.map((item) => {
          const selected = renderedTab === item.id
          return (
            <Tooltip key={item.id}>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  data-java-project-tool-rail-button={item.id}
                  aria-label={item.label}
                  aria-pressed={selected}
                  title={item.label}
                  className={
                    selected
                      ? 'flex size-8 items-center justify-center rounded-md bg-accent text-accent-foreground outline-none focus-visible:ring-1 focus-visible:ring-ring'
                      : 'flex size-8 items-center justify-center rounded-md text-muted-foreground outline-none hover:bg-accent hover:text-accent-foreground focus-visible:ring-1 focus-visible:ring-ring'
                  }
                  onClick={() => toggleProjectTool(item.id)}
                >
                  <item.icon className="size-5" aria-hidden />
                </button>
              </TooltipTrigger>
              <TooltipContent side="left" sideOffset={6}>
                {item.label}
              </TooltipContent>
            </Tooltip>
          )
        })}
      </div>
    </div>
  )
}
