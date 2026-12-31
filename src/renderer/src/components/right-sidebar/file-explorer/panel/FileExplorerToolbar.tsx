import React from 'react'
import { lazyWithPreload as lazy } from '@/app-shell/startup/lazy-with-retry'
import { Crosshair, Ellipsis, ListCollapse, Loader2, RefreshCw, Search } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { WorktreeOpenInMenuItems } from '@/components/sidebar/workspace-actions/open/WorktreeOpenInMenu'
import { useExplorerRevealActiveFile } from '../navigation/use-explorer-reveal-active-file'
import { translate } from '@/i18n/i18n'
import { useTranslate } from '@/i18n/use-translate'
import { useOptionalShortcutLabel } from '@/lib/keyboard/useShortcutLabel'
import { cn } from '@/lib/class-names'
import { JavaProjectMenuItems } from './JavaProjectMenuItems'

const WorkspaceGitMenu = lazy(() => import('@/components/sidebar/ProjectGitMenu'))

export type FileExplorerHeaderActions = {
  leadingAction?: React.ReactNode
}

type FileExplorerToolbarProps = FileExplorerHeaderActions & {
  repoName: string
  worktreePath: string
  connectionId?: string | null
  runtimeEnvironmentId?: string | null
  ownerUnresolved?: boolean
  workspaceId?: string | null
  /** An agent's folder shared with this account: it lives on its host, so nothing opens or copies a
   *  path on this computer for it. */
  hostOnly?: boolean
  refresh: {
    isRefreshing: boolean
    showRefreshSpinner: boolean
    handleRefresh: () => void
  }
  canCollapseAll: boolean
  onCollapseAll: () => void
  supportsGit: boolean
  showGitIgnoredFiles: boolean
  onToggleGitIgnoredFiles: () => void
  compactFolders: boolean
  onCompactFoldersChange: (checked: boolean) => void
  showDotfiles: boolean
  onToggleDotfiles: () => void
  searchOpen: boolean
  hasActiveSearchFilters: boolean
  searchRegionId?: string
  searchToggleRef?: React.Ref<HTMLButtonElement>
  onToggleSearch: () => void
}

function formatOpenInAppLabel(appName: string): string {
  return translate(
    'auto.components.right.sidebar.FileExplorerToolbar.openInApp',
    'Open in {{app}}',
    {
      app: appName
    }
  )
}

export function FileExplorerToolbar({
  repoName,
  leadingAction,
  worktreePath,
  hostOnly = false,
  connectionId,
  runtimeEnvironmentId,
  ownerUnresolved,
  workspaceId,
  refresh,
  canCollapseAll,
  onCollapseAll,
  supportsGit,
  showGitIgnoredFiles,
  onToggleGitIgnoredFiles,
  compactFolders,
  onCompactFoldersChange,
  showDotfiles,
  onToggleDotfiles,
  searchOpen,
  hasActiveSearchFilters,
  searchRegionId,
  searchToggleRef,
  onToggleSearch
}: FileExplorerToolbarProps): React.JSX.Element {
  const t = useTranslate()
  const { canRevealActiveFile, onRevealActiveFile } = useExplorerRevealActiveFile(
    workspaceId ?? null,
    worktreePath
  )
  const toggleDotfilesShortcut = useOptionalShortcutLabel('fileExplorer.toggleDotfiles')
  const panelSearchShortcut = useOptionalShortcutLabel('page.search')
  const globalSearchShortcut = useOptionalShortcutLabel('sidebar.search.toggle')
  const searchShortcuts = [panelSearchShortcut, globalSearchShortcut].filter(
    (label, index, all): label is string => Boolean(label) && all.indexOf(label) === index
  )
  const searchLabel = t('auto.components.right.sidebar.SearchQueryRow.queryLabel', 'Search files')
  const projectTitle = (
    <span className="min-w-0 flex-1 truncate text-xs font-medium text-foreground" title={repoName}>
      {repoName}
    </span>
  )
  return (
    <div
      data-explorer-toolbar=""
      className={cn(
        'flex min-w-0 px-2',
        leadingAction
          ? 'shrink-0 flex-col border-b border-worktree-sidebar-border'
          : 'h-7 min-h-7 items-center gap-1.5'
      )}
    >
      {leadingAction ? (
        <div data-project-tab-strip="" className="flex h-9 min-w-0 items-center gap-1">
          {supportsGit && workspaceId && !hostOnly && !ownerUnresolved ? (
            <WorkspaceGitMenu.WithFallback
              key={workspaceId}
              workspaceId={workspaceId}
              fallback={projectTitle}
            />
          ) : (
            projectTitle
          )}
          {leadingAction}
        </div>
      ) : (
        projectTitle
      )}
      <div className={cn('flex items-center', leadingAction ? 'h-7 gap-1' : 'gap-1.5')}>
        {leadingAction && supportsGit && !hostOnly && !ownerUnresolved && projectTitle}
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              ref={searchToggleRef}
              type="button"
              variant="ghost-muted-disclosure"
              size="icon-xs"
              data-explorer-search-toggle=""
              className="relative"
              aria-label={searchLabel}
              aria-expanded={searchOpen}
              aria-controls={searchRegionId}
              onClick={onToggleSearch}
            >
              <Search className="size-3" />
              {!searchOpen && hasActiveSearchFilters ? (
                <span className="absolute right-0.5 top-0.5 size-1.5 rounded-full bg-foreground" />
              ) : null}
            </Button>
          </TooltipTrigger>
          <TooltipContent side="bottom" sideOffset={4}>
            {searchShortcuts.length > 0
              ? `${searchLabel} (${searchShortcuts.join(' / ')})`
              : searchLabel}
          </TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant="ghost-muted"
              size="icon-xs"
              data-explorer-reveal-active-file=""
              aria-label={t(
                'editorPreview.leftSidebar.revealActiveFile',
                'Locate current file in tree'
              )}
              aria-disabled={!canRevealActiveFile || undefined}
              className={!canRevealActiveFile ? 'text-muted-foreground/50' : undefined}
              onClick={(event) => {
                if (!canRevealActiveFile) {
                  event.preventDefault()
                  return
                }
                onRevealActiveFile()
              }}
            >
              <Crosshair className="size-3" />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="bottom" sideOffset={4}>
            {canRevealActiveFile
              ? t(
                  'editorPreview.leftSidebar.revealActiveFileHint',
                  'Expand and select the active editor file in the project tree'
                )
              : t(
                  'editorPreview.leftSidebar.revealActiveFileUnavailable',
                  'No open file in this workspace'
                )}
          </TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant="ghost-muted"
              size="icon-xs"
              aria-label={t(
                'auto.components.right.sidebar.FileExplorerToolbar.6026b16950',
                'Collapse All'
              )}
              aria-disabled={!canCollapseAll}
              // Native disabled buttons suppress Radix tooltip triggers in Chromium.
              onClick={(event) => {
                if (!canCollapseAll) {
                  event.preventDefault()
                  return
                }
                onCollapseAll()
              }}
            >
              <ListCollapse className="size-3" />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="bottom" sideOffset={4}>
            {t('auto.components.right.sidebar.FileExplorerToolbar.6026b16950', 'Collapse All')}
          </TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant="ghost-muted"
              size="icon-xs"
              aria-label={t(
                'auto.components.right.sidebar.FileExplorerToolbar.d95e30fe28',
                'Refresh Explorer'
              )}
              disabled={refresh.isRefreshing}
              onClick={refresh.handleRefresh}
            >
              {refresh.showRefreshSpinner ? (
                <Loader2 className="size-3 animate-spin" />
              ) : (
                <RefreshCw className="size-3" />
              )}
            </Button>
          </TooltipTrigger>
          <TooltipContent side="bottom" sideOffset={4}>
            {t('auto.components.right.sidebar.FileExplorerToolbar.d95e30fe28', 'Refresh Explorer')}
          </TooltipContent>
        </Tooltip>
        <DropdownMenu>
          <Tooltip>
            <TooltipTrigger asChild>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="ghost-muted"
                  size="icon-xs"
                  aria-label={t(
                    'auto.components.right.sidebar.FileExplorerToolbar.31b4c3195d',
                    'More Explorer Actions'
                  )}
                >
                  <Ellipsis className="size-3" />
                </Button>
              </DropdownMenuTrigger>
            </TooltipTrigger>
            <TooltipContent side="bottom" sideOffset={4}>
              {t(
                'auto.components.right.sidebar.FileExplorerToolbar.31b4c3195d',
                'More Explorer Actions'
              )}
            </TooltipContent>
          </Tooltip>
          <DropdownMenuContent align="end" className="min-w-[12rem]">
            {workspaceId &&
            !hostOnly &&
            !ownerUnresolved &&
            !connectionId &&
            !runtimeEnvironmentId ? (
              <JavaProjectMenuItems worktreeId={workspaceId} />
            ) : null}
            <DropdownMenuCheckboxItem
              checked={compactFolders}
              onCheckedChange={onCompactFoldersChange}
            >
              {t(
                'auto.components.right.sidebar.FileExplorerToolbar.compactFolders',
                'Compact Folders'
              )}
            </DropdownMenuCheckboxItem>
            <DropdownMenuCheckboxItem checked={showDotfiles} onCheckedChange={onToggleDotfiles}>
              {t('auto.components.right.sidebar.FileExplorerToolbar.78f133232c', 'Show Dotfiles')}
              {toggleDotfilesShortcut ? (
                <DropdownMenuShortcut>{toggleDotfilesShortcut}</DropdownMenuShortcut>
              ) : null}
            </DropdownMenuCheckboxItem>
            {supportsGit ? (
              <DropdownMenuCheckboxItem
                checked={showGitIgnoredFiles}
                onCheckedChange={onToggleGitIgnoredFiles}
              >
                {t(
                  'auto.components.right.sidebar.FileExplorerToolbar.d238264654',
                  'Show Git Ignored Files'
                )}
              </DropdownMenuCheckboxItem>
            ) : null}
            {hostOnly ? null : (
              <>
                <DropdownMenuSeparator />
                <WorktreeOpenInMenuItems
                  worktreePath={worktreePath}
                  connectionId={connectionId}
                  runtimeEnvironmentId={runtimeEnvironmentId}
                  ownerUnresolved={ownerUnresolved}
                  workspace={workspaceId ? { workspaceId } : null}
                  formatLabel={formatOpenInAppLabel}
                />
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  )
}
