import React from 'react'
import { OrcaWorkspaceBoardIcon } from '@/components/icons/OrcaSpecialIcons'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { isWorkspaceBoardAvailable } from '../../../../../shared/settings/workspace-board-availability'
import { ScrollToCurrentWorkspaceToolbarButton } from '../worktree-list/navigation/ScrollToCurrentWorkspaceToolbarButton'
import { useWorkspaceBoardOpenState } from '../workspace-board/surface/workspace-board-open-state'
import { TOGGLE_WORKSPACE_BOARD_EVENT } from '../workspace-board/surface/useWorkspaceBoardPanel'

/** Locate current and Workspace board live next to the list title, separated from it by a hairline. */
export function SidebarHeaderTitleActions(): React.JSX.Element {
  const t = useTranslate()
  const workspaceBoardOpen = useWorkspaceBoardOpenState()
  const workspaceBoardAvailable = useAppStoreKey('settings', isWorkspaceBoardAvailable)
  return (
    <>
      <ScrollToCurrentWorkspaceToolbarButton />
      {workspaceBoardAvailable ? (
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant={workspaceBoardOpen ? 'secondary' : 'ghost'}
              size="icon-xs"
              aria-label={t('auto.components.sidebar.SidebarToolbar.49f62c5665', 'Workspace board')}
              aria-pressed={workspaceBoardOpen}
              data-workspace-board-trigger=""
              className="text-muted-foreground"
              onClick={() => window.dispatchEvent(new CustomEvent(TOGGLE_WORKSPACE_BOARD_EVENT))}
            >
              <OrcaWorkspaceBoardIcon className="size-3.5" />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="bottom" sideOffset={4}>
            {workspaceBoardOpen
              ? t('auto.components.sidebar.SidebarToolbar.a30e34eb5c', 'Close workspace board')
              : t('auto.components.sidebar.SidebarToolbar.49f62c5665', 'Workspace board')}
          </TooltipContent>
        </Tooltip>
      ) : null}
    </>
  )
}
