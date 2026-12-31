import React from 'react'
import { PanelLeftDashed } from 'lucide-react'
import { appStoreActions } from '@/store/actions'
import type { Translate } from '@/i18n/use-translate'
import type { AppRailCustomizeRow } from './AppRailCustomizeMenu'
import { setRailDestinationShown, type AppRailDestinationId } from './app-rail-destinations'
import { trackAppRailAutoHideToggled } from './app-rail-telemetry'

/** The rail's "…" menu rows: shown pages, then Auto-hide on the vertical rail. */
export function buildAppRailCustomizeRows({
  horizontal,
  availableDestinations,
  shownDestinations,
  autoHide,
  t,
  destinationLabel,
  destinationIcon
}: {
  horizontal: boolean
  availableDestinations: readonly AppRailDestinationId[]
  shownDestinations: readonly AppRailDestinationId[]
  autoHide: boolean
  t: Translate
  destinationLabel: (id: AppRailDestinationId) => string
  destinationIcon: (
    id: AppRailDestinationId,
    size: number,
    strokeWidth?: number,
    className?: string
  ) => React.ReactNode
}): AppRailCustomizeRow[] {
  const shownDestinationSet = new Set(shownDestinations)
  const customizeRows: AppRailCustomizeRow[] = (horizontal ? [] : availableDestinations).map(
    (id) => ({
      id,
      label: destinationLabel(id),
      icon: destinationIcon(id, 14, undefined, 'size-3.5'),
      shown: shownDestinationSet.has(id),
      onToggle: () => setRailDestinationShown(id, !shownDestinationSet.has(id))
    })
  )
  // The Dock's "Turn Hiding On": a rail setting, so it sits below the page rows in the same menu.
  if (!horizontal) {
    customizeRows.push({
      id: 'autoHide',
      label: t('appRail.autoHide', 'Auto-hide rail'),
      icon: <PanelLeftDashed className="size-3.5" aria-hidden />,
      shown: autoHide,
      separatorBefore: true,
      onToggle: () => {
        trackAppRailAutoHideToggled(!autoHide, 'customize_menu')
        appStoreActions.updateAppRailPreferences({ appRailAutoHide: !autoHide })
      }
    })
  }
  return customizeRows
}
