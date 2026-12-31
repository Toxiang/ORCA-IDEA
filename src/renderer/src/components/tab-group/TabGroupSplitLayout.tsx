import type { TabGroupLayoutNode } from '../../../../shared/workspace-layout/tab-groups/tab-types'
import { useContext, useId, useState } from 'react'
import { appStoreActions } from '@/store/actions'
import { bottomToolLeaf } from '../../../../shared/workspace-layout/tab-groups/bottom-tool-layout'
import { supportsBottomTools } from '@/lib/workspace/bottom-tool-group'
import { findSiblingGroupId } from '../../../../shared/workspace-layout/tab-groups/tab-group-layout-tree'
import { TabGroupSplitNodeTree } from './TabGroupSplitNodeTree'
import { WorkspaceBottomTools } from './WorkspaceBottomTools'
import { WorkspaceTabDragLayer } from './WorkspaceTabDragLayer'
import { BotHomeChat } from '../bots/BotHomeChat'
import { TeammateViewingRow } from '../bots/people/TeammateViewingRow'
import { isPersonWorkspaceKey } from '../../../../shared/workspace/identity/person-workspace-key'
import { WorkspaceProjectSidebarContext } from '../terminal/workbench/TerminalWorkbenchContainer'
import { MavenBuildPane } from '../java-workspace/MavenBuildPane'
import { JavaRunPane } from '../java-workspace/JavaRunPane'
import { JavaTaskTraySource } from '../java-workspace/JavaTaskTraySource'
import { useJavaTaskTray } from '../java-workspace/use-java-task-tray'
import { supportsMavenToolWindows } from '../java-workspace/maven-tool-window-support'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { BottomToolWindow } from './BottomToolWindow'

/** Compose main-window chrome around the shared drag scope/tree; other hosts supply their own chrome. */
export default function TabGroupSplitLayout({
  layout,
  worktreeId,
  focusedGroupId,
  isWorktreeActive
}: {
  layout: TabGroupLayoutNode
  worktreeId: string
  focusedGroupId?: string
  isWorktreeActive: boolean
}): React.JSX.Element {
  const isTeammateWorkspace = isPersonWorkspaceKey(worktreeId)
  const showTeammateBanner = isTeammateWorkspace && isWorktreeActive
  const showBottomTools = isWorktreeActive && supportsBottomTools(worktreeId)
  const showJavaTools = isWorktreeActive && !isTeammateWorkspace && supportsMavenToolWindows()
  const tray = useJavaTaskTray(worktreeId, showJavaTools)
  const bottomToolTab = useAppStoreKey('bottomToolTab')
  const bottomToolWorktreeId = useAppStoreKey('bottomToolWorktreeId')
  const bottomToolRatio = useAppStoreKey('bottomToolRatio')
  const bottomToolActive = bottomToolTab !== null && bottomToolWorktreeId === worktreeId
  const buildPaneId = useId()
  const runPaneId = useId()
  const { buildId, hasRunPane, visible } = tray
  const taskPane =
    visible === 'build' && buildId ? (
      <MavenBuildPane
        key={buildId}
        buildId={buildId}
        worktreeId={worktreeId}
        id={buildPaneId}
        onClose={() => tray.update({ selected: null })}
      />
    ) : visible === 'run' ? (
      <JavaRunPane
        worktreeId={worktreeId}
        id={runPaneId}
        onClose={() => tray.update({ selected: null })}
      />
    ) : null
  const bottomPane = bottomToolActive
    ? {
        content: <BottomToolWindow worktreeId={worktreeId} />,
        ratio: bottomToolRatio,
        onRatioChange: (ratio: number) => appStoreActions.setBottomToolRatio(ratio)
      }
    : undefined
  const projectSidebar = useContext(WorkspaceProjectSidebarContext)
  const bottomGroupId = bottomToolLeaf(layout)?.groupId
  const [collapsedGroupId, setCollapsedGroupId] = useState<string>()
  const collapsed = Boolean(
    bottomGroupId && collapsedGroupId === bottomGroupId && focusedGroupId !== bottomGroupId
  )
  if (collapsedGroupId && !collapsed) {
    setCollapsedGroupId(undefined)
  }
  return (
    <WorkspaceTabDragLayer worktreeId={worktreeId} enabled={isWorktreeActive}>
      {({ isTabDragActive, hoveredTabInsertion, setDragRootNode }) => (
        /* One app canvas behind every group: the strips, the 6px seams and the area around pane cards. */
        <div
          ref={setDragRootNode}
          data-has-top-banner={showTeammateBanner ? '' : undefined}
          className="tab-group-canvas flex flex-col flex-1 min-w-0 min-h-0 overflow-hidden workspace-sidebar-seam"
        >
          {showJavaTools && (
            <JavaTaskTraySource worktreeId={worktreeId} onSnapshot={tray.onSnapshot} />
          )}
          {/* A teammate's workspace: one row across every strip says whose it is, and drags the window. */}
          {showTeammateBanner ? <TeammateViewingRow view={worktreeId} /> : null}
          <div
            data-teammate-split-body={showTeammateBanner ? '' : undefined}
            className="flex flex-1 min-w-0 min-h-0 overflow-hidden"
          >
            <TabGroupSplitNodeTree
              layout={layout}
              worktreeId={worktreeId}
              focusedGroupId={focusedGroupId}
              isWorktreeActive={isWorktreeActive}
              isTabDragActive={isTabDragActive}
              hoveredTabInsertion={hoveredTabInsertion}
              bottomToolsCollapsed={collapsed}
              alternateBottomPane={
                bottomPane ??
                (taskPane
                  ? {
                      content: taskPane,
                      ratio: tray.ratio,
                      onRatioChange: (ratio) => tray.update({ ratio })
                    }
                  : undefined)
              }
              projectSidebar={isWorktreeActive ? projectSidebar : null}
            />
          </div>
          {isWorktreeActive && !isTeammateWorkspace ? (
            <BotHomeChat workspaceId={worktreeId} />
          ) : null}
          {(showBottomTools || buildId || hasRunPane) && (
            <WorkspaceBottomTools
              worktreeId={worktreeId}
              groupId={bottomGroupId}
              expanded={!collapsed}
              showWorkspaceTools={showBottomTools}
              buildPane={
                buildId
                  ? {
                      id: buildPaneId,
                      open: visible === 'build',
                      onToggle: () => {
                        if (bottomToolActive) {
                          appStoreActions.closeBottomTool()
                        }
                        tray.update({ selected: visible === 'build' ? null : 'build' })
                      }
                    }
                  : undefined
              }
              runPane={
                hasRunPane
                  ? {
                      id: runPaneId,
                      debug: tray.debug,
                      open: visible === 'run',
                      onToggle: () => {
                        if (bottomToolActive) {
                          appStoreActions.closeBottomTool()
                        }
                        tray.update({ selected: visible === 'run' ? null : 'run' })
                      }
                    }
                  : undefined
              }
              onShowToolGroup={() => {
                if (bottomToolActive) {
                  appStoreActions.closeBottomTool()
                }
                if (visible) {
                  tray.update({ selected: null })
                }
                setCollapsedGroupId(undefined)
              }}
              onCollapse={() => {
                if (bottomToolActive) {
                  appStoreActions.closeBottomTool()
                }
                if (visible) {
                  tray.update({ selected: null })
                }
                if (!bottomGroupId) {
                  return
                }
                const topGroupId = findSiblingGroupId(layout, bottomGroupId)
                if (topGroupId && focusedGroupId === bottomGroupId) {
                  appStoreActions.focusGroup(worktreeId, topGroupId)
                }
                setCollapsedGroupId(bottomGroupId)
              }}
            />
          )}
        </div>
      )}
    </WorkspaceTabDragLayer>
  )
}
