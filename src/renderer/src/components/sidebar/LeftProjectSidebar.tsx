import { lazyWithPreload as lazy } from '@/app-shell/startup/lazy-with-retry'
import { X } from 'lucide-react'
import { appStoreActions } from '@/store/actions'
import { useAppStoreFields, useAppStoreKey } from '@/store/use-app-store-keys'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { FileExplorer } from '@/components/right-sidebar/right-sidebar-panel-loaders'
import { useTranslate } from '@/i18n/use-translate'

const LinkedFolderList = lazy(
  () => import('@/components/right-sidebar/file-explorer/panel/LinkedFolderList')
)

export function LeftProjectSidebar(): React.JSX.Element {
  const t = useTranslate()
  const sidebarOpen = useAppStoreKey('sidebarOpen')
  const workspacesLabel = t('appRail.workspaces', 'Workspaces')
  const closeProjectLabel = t('editorPreview.leftSidebar.closeProject', 'Close project tree')
  const closeProject = (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label={closeProjectLabel}
          onClick={() => appStoreActions.setLeftSidebarView('workspaces')}
        >
          <X className="size-4" />
        </Button>
      </TooltipTrigger>
      <TooltipContent side="bottom" sideOffset={4}>
        {closeProjectLabel}
      </TooltipContent>
    </Tooltip>
  )
  const linkedFolder = useAppStoreFields(
    ['linkedExplorerFolder', 'activeWorktreeId', 'rightSidebarRouteRequestId'],
    ({ linkedExplorerFolder: folder, activeWorktreeId, rightSidebarRouteRequestId }) =>
      folder?.shownInWorktreeId === activeWorktreeId &&
      folder?.routeRequestId === rightSidebarRouteRequestId
        ? folder
        : null
  )
  const fallback = (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex h-9 shrink-0 items-center px-2">{closeProject}</div>
      <div className="grid flex-1 place-items-center px-3 text-center text-2xs text-muted-foreground">
        {t('editorPreview.leftSidebar.loadingFiles', '加载文件树…')}
      </div>
    </div>
  )
  return (
    <div
      data-left-project-sidebar=""
      data-orca-explorer-host="left-project"
      className="flex min-h-0 flex-1 flex-col bg-worktree-sidebar"
    >
      {linkedFolder ? (
        <>
          <div className="flex h-9 shrink-0 items-center gap-1 border-b border-worktree-sidebar-border px-2">
            {closeProject}
            <span className="text-xs font-medium">{workspacesLabel}</span>
          </div>
          <LinkedFolderList.WithFallback
            folder={linkedFolder}
            onExit={() => appStoreActions.showLeftProjectFiles()}
            fallback={null}
            recoveryEnabled={sidebarOpen}
          />
        </>
      ) : (
        <FileExplorer.WithFallback
          leadingAction={closeProject}
          fallback={fallback}
          recoveryEnabled={sidebarOpen}
        />
      )}
    </div>
  )
}
