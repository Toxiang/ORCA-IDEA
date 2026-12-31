import React from 'react'
import { CircleHelp, Settings } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useShortcutKeyDetails } from '@/lib/keyboard/useShortcutLabel'
import { ShortcutKeyCombo } from '@/components/ui/ShortcutKeyCombo'
import { useSetupGuideProgress } from '../../setup-guide/use-setup-guide-progress'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import type { SetupMilestones } from './help-menu-controller'
import { HelpMenu } from './HelpMenu'
import { appStoreActions } from '@/store/actions'

export function SettingsTooltipLabel(): React.JSX.Element {
  const t = useTranslate()
  const settingsShortcut = useShortcutKeyDetails('app.settings')
  return (
    <>
      {t('auto.components.sidebar.SidebarSettingsHelpMenu.a428c25998', 'Settings')}
      {settingsShortcut.keys.length > 0 ? (
        <ShortcutKeyCombo
          keys={settingsShortcut.keys}
          doubleTap={settingsShortcut.doubleTap}
          className="gap-0.5"
          size="compact"
        />
      ) : null}
    </>
  )
}

/** Milestones to show in Help, or null once core setup is done. Runs setup-guide refresh work while mounted. */
export function useSetupMilestones(): SetupMilestones | null {
  const setupProgress = useSetupGuideProgress(true, false, false)
  const show = setupProgress.ready && setupProgress.coreDoneCount < setupProgress.coreTotal
  const done = setupProgress.coreDoneCount
  const total = setupProgress.coreTotal
  return React.useMemo(() => (show ? { done, total } : null), [show, done, total])
}

/** Settings is a center page action, not a popup menu; repeating it keeps the current Settings category. */
export function SidebarSettingsButton({
  projectScoped = false
}: {
  projectScoped?: boolean
} = {}): React.JSX.Element {
  const t = useTranslate()
  const openSettingsPage = appStoreActions.openSettingsPage
  const settingsActive = useAppStoreKey('activeView', (activeView) => activeView === 'settings')
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="ghost"
          size="icon-xs"
          type="button"
          aria-label={
            projectScoped
              ? t('sidebar.projectWindow.settingsOpensInMain', 'Settings (opens in main window)')
              : t('auto.components.sidebar.SidebarSettingsHelpMenu.a428c25998', 'Settings')
          }
          aria-current={settingsActive ? 'page' : undefined}
          data-active={settingsActive || undefined}
          data-sidebar-settings-button=""
          className={
            settingsActive
              ? 'bg-worktree-sidebar-accent text-worktree-sidebar-foreground'
              : 'text-muted-foreground'
          }
          onClick={() => {
            if (!settingsActive) {
              openSettingsPage()
            }
          }}
        >
          <Settings className="size-3.5" />
        </Button>
      </TooltipTrigger>
      <TooltipContent side="top" sideOffset={4} className="flex items-center gap-1.5">
        {projectScoped ? (
          t('sidebar.projectWindow.settingsOpensInMain', 'Settings (opens in main window)')
        ) : (
          <SettingsTooltipLabel />
        )}
      </TooltipContent>
    </Tooltip>
  )
}

export function SidebarHelpMenuButton(): React.JSX.Element {
  const t = useTranslate()
  const milestones = useSetupMilestones()
  return (
    <HelpMenu
      side="top"
      align="start"
      milestones={milestones}
      trigger={
        <Button
          variant="ghost"
          size="icon-xs"
          type="button"
          aria-label={t('auto.components.sidebar.SidebarSettingsHelpMenu.2991a0106c', 'Help')}
          data-sidebar-help-menu=""
          className="text-muted-foreground"
        >
          <CircleHelp className="size-3.5" />
        </Button>
      }
    />
  )
}

export function SidebarSettingsHelpMenu({
  projectScoped = false
}: {
  projectScoped?: boolean
} = {}): React.JSX.Element {
  return (
    <div className="flex items-center gap-1">
      <SidebarSettingsButton projectScoped={projectScoped} />
      <SidebarHelpMenuButton />
    </div>
  )
}
