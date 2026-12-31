import React from 'react'
import { useUiLanguageRevision } from '@/i18n/use-ui-language-revision'
import { useTranslate } from '@/i18n/use-translate'
import { SidebarHelpMenuButton, SidebarSettingsButton } from './SidebarSettingsHelpMenu'
import { SidebarAccountMenu } from './SidebarAccountMenu'

type SidebarToolbarProps = {
  workspaceBoardAvailable?: boolean
  workspaceBoardOpen?: boolean
  workspaceBoardDragPreviewOpen?: boolean
  onWorkspaceBoardToggle?: () => void
  projectScoped?: boolean
}

const SidebarToolbar = React.memo(function SidebarToolbar({
  projectScoped = false
}: SidebarToolbarProps) {
  // Subscribe across this memo boundary so asynchronously applied locale changes relabel the toolbar and its children.
  useUiLanguageRevision()
  const t = useTranslate()
  const label = t('sidebar.systemActions.label', 'System actions')
  const menuGroupLabel = t('sidebar.menuGroup.label', 'Menus')
  return (
    <div data-sidebar-toolbar="" data-sidebar-system-actions="" className="mt-auto shrink-0">
      <div
        role="toolbar"
        aria-label={label}
        className="flex items-center gap-1 border-t border-worktree-sidebar-border px-2 py-1.5"
      >
        <div
          role="group"
          aria-label={menuGroupLabel}
          data-sidebar-menu-group=""
          className="flex items-center gap-1"
        >
          <SidebarAccountMenu />
          <SidebarHelpMenuButton />
        </div>
        <span
          aria-hidden
          data-sidebar-system-divider=""
          className="mx-0.5 h-4 w-px shrink-0 bg-worktree-sidebar-border"
        />
        <SidebarSettingsButton projectScoped={projectScoped} />
      </div>
    </div>
  )
})

export default SidebarToolbar
