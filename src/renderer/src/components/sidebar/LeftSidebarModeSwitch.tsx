import type { ComponentType } from 'react'
import { GitCommitHorizontal, X } from 'lucide-react'
import { OrcaProjectIcon } from '@/components/icons/OrcaSpecialIcons'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { appStoreActions } from '@/store/actions'
import { useAppStoreKey, useAppStoreEntry } from '@/store/use-app-store-keys'
import { cn } from '@/lib/class-names'

export function LeftSidebarModeSwitch() {
  const t = useTranslate()
  const view = useAppStoreKey('leftSidebarView')
  const id = useAppStoreKey('activeWorktreeId')
  const count = useAppStoreEntry(
    'gitStatusByWorktree',
    id,
    (entries) => new Set(entries?.map((entry) => entry.path)).size
  )
  const tabs = (
    <div
      data-left-sidebar-mode-switch=""
      className="@container flex min-w-0 flex-1 items-center gap-0.5"
      role="group"
      aria-label={t('editorPreview.leftSidebar.modeSwitchLabel', 'Sidebar view')}
    >
      {(['project', 'commit'] as const).map((mode) => {
        const project = mode === 'project'
        const active = mode === view
        const title = project
          ? t('editorPreview.leftSidebar.project', '项目')
          : t('editorPreview.leftSidebar.commit', '提交')
        const Icon = (project ? OrcaProjectIcon : GitCommitHorizontal) as ComponentType<{
          className?: string
        }>
        return (
          <Button
            key={mode}
            type="button"
            variant="ghost-muted"
            size="xs-compact"
            className={cn(
              active &&
                'bg-worktree-sidebar-accent font-semibold text-worktree-sidebar-foreground shadow-xs ring-1 ring-worktree-sidebar-foreground/15 hover:bg-worktree-sidebar-accent hover:text-worktree-sidebar-foreground'
            )}
            data-left-sidebar-view={mode}
            data-state={active ? 'active' : 'inactive'}
            aria-pressed={active}
            aria-current={active ? 'page' : undefined}
            aria-label={title}
            title={title}
            onClick={() => appStoreActions.setLeftSidebarView(mode)}
          >
            <Icon
              className={cn(
                'size-3.5',
                active ? 'text-worktree-sidebar-foreground' : 'text-muted-foreground'
              )}
            />
            <span className="@max-[116px]:sr-only">{title}</span>
            {!project && count > 0 && (
              <span
                className={cn(
                  'text-2xs tabular-nums @max-[76px]:hidden',
                  active ? 'text-worktree-sidebar-foreground/80' : 'text-muted-foreground'
                )}
              >
                {count}
              </span>
            )}
          </Button>
        )
      })}
    </div>
  )
  if (view !== 'commit') {
    return tabs
  }
  return (
    <div className="flex h-9 shrink-0 items-center gap-1 border-b border-worktree-sidebar-border px-2">
      {tabs}
      <Button
        variant="ghost-muted"
        size="icon-xs"
        aria-label={t('editorPreview.leftSidebar.closeProject', 'Close project tree')}
        onClick={() => appStoreActions.setLeftSidebarView('workspaces')}
      >
        <X className="size-4" />
      </Button>
    </div>
  )
}
