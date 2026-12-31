import React from 'react'
import { OrcaWorkspaceIcon } from '@/components/icons/OrcaSpecialIcons'
import { useAppStoreFields, useAppStoreKey } from '@/store/use-app-store-keys'
import { appStoreActions } from '@/store/actions'
import { useTranslate } from '@/i18n/use-translate'
import { selectActivityInboxEnabled } from '@/lib/activity-center-enabled'
import { ActivityRailButton } from '../../app-rail/ActivityRailButton'
import {
  APP_RAIL_ICON_SIZE,
  APP_RAIL_ICON_STROKE_WIDTH,
  AppRailButton,
  RailItem
} from '../../app-rail/AppRailButton'
import { WORKSPACE_LIST_REGION_ID } from '../../app-rail/app-rail-layout'

/** The paired Workspaces / Activity list switch. It only changes the left list body. */
export function SidebarListSwitch(): React.JSX.Element {
  const t = useTranslate()
  const sidebarBody = useAppStoreKey('sidebarBody') ?? 'workspaces'
  const activityInbox = useAppStoreFields(['settings', 'appRailIntroStage'], (state) =>
    selectActivityInboxEnabled(state)
  )
  const agentsActive = activityInbox && sidebarBody === 'agents'
  const workspacesLabel = t('sidebar.workspaceList.label', 'Workspace list')
  const setSidebarBody = appStoreActions.setSidebarBody
  return (
    <div
      data-sidebar-list-switch=""
      role="group"
      aria-label={t('sidebar.listSwitch.label', 'Sidebar lists')}
      className="flex shrink-0 items-center gap-0.5 rounded-md border border-worktree-sidebar-border bg-worktree-sidebar-foreground/5 p-0.5"
    >
      <RailItem tooltip={workspacesLabel} tooltipSide="bottom">
        <AppRailButton
          itemId="workspaces"
          icon={
            <OrcaWorkspaceIcon
              size={APP_RAIL_ICON_SIZE}
              strokeWidth={APP_RAIL_ICON_STROKE_WIDTH}
              aria-hidden
            />
          }
          label={workspacesLabel}
          active={!agentsActive}
          tabStop
          data-sidebar-workspaces-button=""
          onClick={() => setSidebarBody?.('workspaces')}
        />
      </RailItem>
      {activityInbox ? (
        <ActivityRailButton
          active={agentsActive}
          expanded={agentsActive}
          controls={agentsActive ? WORKSPACE_LIST_REGION_ID : undefined}
          tabStop
          tooltipSide="bottom"
          onClick={() => setSidebarBody?.('agents')}
        />
      ) : null}
    </div>
  )
}
