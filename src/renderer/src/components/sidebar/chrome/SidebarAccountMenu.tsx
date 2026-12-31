import React, { useMemo } from 'react'
import { useHelpMenuController } from './help-menu-controller'
import { useSetupGuideProgressSnapshot } from '../../setup-guide/setup-guide-progress-snapshot'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { appStoreActions } from '@/store/actions'
import { AppRailAccountMenu } from '@/components/app-rail/AppRailAccountMenu'

export function SidebarAccountMenu(): React.JSX.Element {
  const help = useHelpMenuController(null, 'grouped')
  const setupProgress = useSetupGuideProgressSnapshot()
  const milestones = useMemo(
    () =>
      setupProgress?.ready && setupProgress.done < setupProgress.total
        ? { done: setupProgress.done, total: setupProgress.total }
        : null,
    [setupProgress]
  )
  const settingsActive = useAppStoreKey('activeView', (activeView) => activeView === 'settings')
  const openSettings = (): void => {
    if (!settingsActive) {
      appStoreActions.openSettingsPage()
    }
  }
  return (
    <>
      <AppRailAccountMenu
        variant="footer"
        help={help}
        milestones={milestones}
        settingsActive={settingsActive}
        onOpenSettings={openSettings}
        tabStop={false}
      />
      {help.dialog}
    </>
  )
}
