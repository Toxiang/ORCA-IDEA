import React, { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useAppStoreFields, useAppStoreKey } from '@/store/use-app-store-keys'
import { useTranslate } from '@/i18n/use-translate'
import { isWebClientLocation } from '@/app-shell/platform/web-client-location'
import { AppRailDivider } from '../../app-rail/AppRailDivider'
import { AppRailMoreMenu } from '../../app-rail/AppRailMoreMenu'
import {
  APP_RAIL_ICON_SIZE,
  APP_RAIL_ICON_STROKE_WIDTH,
  AppRailButton,
  RailItem,
  type AppRailItemId
} from '../../app-rail/AppRailButton'
import {
  appRailDestinationIcons,
  appRailDestinationLabel
} from '../../app-rail/app-rail-destination-display'
import { APP_RAIL_DESTINATION_IDS, selectAppRailVisible } from '../../app-rail/app-rail-layout'
import {
  activateRailDestination,
  selectShownRailDestinationsKey,
  shownRailDestinationsFromKey,
  type AppRailDestinationId
} from '../../app-rail/app-rail-destinations'
import { APP_RAIL_HORIZONTAL_SLOT_PX, partitionAppRail } from '../../app-rail/app-rail-overflow'
import { railItemOwningFocus } from '../../app-rail/app-rail-focus-ownership'
import { useAppRailToolbarInput } from '../../app-rail/use-app-rail-toolbar-input'

const GLOBAL_RAIL_TOOL_IDS: ReadonlySet<AppRailDestinationId> = new Set(['plugins', 'mobile'])

function useSidebarRailCapacity(
  toolbar: HTMLDivElement | null,
  dividers: number,
  onWillChange: () => void,
  sidebarWidth: number
): number {
  const [capacity, setCapacity] = useState(Number.POSITIVE_INFINITY)
  const lastRef = useRef(Number.POSITIVE_INFINITY)
  const onWillChangeRef = useRef(onWillChange)
  useLayoutEffect(() => {
    onWillChangeRef.current = onWillChange
  })
  useLayoutEffect(() => {
    if (!toolbar) {
      return
    }
    let retired = false
    const applyWidth = (width: number): void => {
      if (retired) {
        return
      }
      const style = getComputedStyle(toolbar)
      const px = (value: string): number => Number.parseFloat(value) || 0
      const next = Math.max(
        0,
        Math.floor(
          (width -
            px(style.paddingLeft) -
            px(style.paddingRight) +
            px(style.columnGap) -
            dividers * 9) /
            APP_RAIL_HORIZONTAL_SLOT_PX
        )
      )
      if (next === lastRef.current) {
        return
      }
      if (lastRef.current !== Number.POSITIVE_INFINITY) {
        onWillChangeRef.current()
      }
      lastRef.current = next
      setCapacity(next)
    }
    const measure = (): void => {
      if (retired) {
        return
      }
      const rect = toolbar.getBoundingClientRect()
      const fallbackWidth = Math.max(0, (sidebarWidth ?? 280) - 16)
      applyWidth(rect.width > 0 ? rect.width : fallbackWidth)
    }
    // The parent column applies its width in its own layout effect, after this child's.
    applyWidth(Math.max(0, (sidebarWidth ?? 280) - 16))
    // Layout effects can run before the resized sidebar column paints its new width.
    const firstFrame = requestAnimationFrame(measure)
    if (typeof ResizeObserver === 'undefined') {
      return () => {
        retired = true
        cancelAnimationFrame(firstFrame)
      }
    }
    const observer = new ResizeObserver(measure)
    observer.observe(toolbar)
    return () => {
      retired = true
      cancelAnimationFrame(firstFrame)
      observer.disconnect()
    }
  }, [toolbar, dividers, sidebarWidth])
  return capacity
}

/** Center-page destinations under the search row; Activity and panel toggles live elsewhere. */
export function SidebarAppRail(): React.JSX.Element | null {
  const t = useTranslate()
  const sidebarWidth = useAppStoreKey('sidebarWidth')
  const appRailVisible = useAppStoreFields(['settings', 'appRailIntroStage'], (state) =>
    selectAppRailVisible(state)
  )
  const skillsPageAvailable = useAppStoreKey(
    'settings',
    (settings) => settings?.skillsPageAvailable === true
  )
  const shownDestinationsKey = useAppStoreFields(['settings', 'appRailPreview'], (state) =>
    selectShownRailDestinationsKey(state)
  )
  const activeView = useAppStoreKey('activeView')
  const currentDestination = useMemo(
    () => APP_RAIL_DESTINATION_IDS.find((id) => id === activeView) ?? null,
    [activeView]
  )
  const preferenceDestinations = useMemo(
    () => shownRailDestinationsFromKey(shownDestinationsKey),
    [shownDestinationsKey]
  )
  const availableDestinations = useMemo<AppRailDestinationId[]>(
    () =>
      preferenceDestinations.filter(
        (id) =>
          (id !== 'plugins' || !isWebClientLocation()) && (id !== 'skills' || skillsPageAvailable)
      ),
    [preferenceDestinations, skillsPageAvailable]
  )
  const hasGlobalTools = availableDestinations.some((id) => GLOBAL_RAIL_TOOL_IDS.has(id))
  const dividers = hasGlobalTools ? 1 : 0
  const toolbarRef = useRef<HTMLDivElement | null>(null)
  const [toolbar, setToolbar] = useState<HTMLDivElement | null>(null)
  const attachToolbar = useCallback((node: HTMLDivElement | null) => {
    toolbarRef.current = node
    setToolbar(node)
  }, [])
  const transitionOwnerRef = useRef<AppRailItemId | null>(null)
  const sampleFocusOwner = useCallback(() => {
    transitionOwnerRef.current = toolbarRef.current ? railItemOwningFocus(toolbarRef.current) : null
  }, [])
  const capacity = useSidebarRailCapacity(toolbar, dividers, sampleFocusOwner, sidebarWidth)
  const partition = partitionAppRail(availableDestinations.length, capacity, false, false, false)
  const railDestinations = availableDestinations.slice(0, partition.shownDestinations)
  const foldedDestinations = availableDestinations.slice(partition.shownDestinations)
  const primaryDestinations = railDestinations.filter((id) => !GLOBAL_RAIL_TOOL_IDS.has(id))
  const globalDestinations = railDestinations.filter((id) => GLOBAL_RAIL_TOOL_IDS.has(id))
  const activeItem: AppRailItemId | null = currentDestination
    ? railDestinations.includes(currentDestination)
      ? currentDestination
      : foldedDestinations.includes(currentDestination)
        ? 'more'
        : null
    : null
  const renderedItems = useMemo<AppRailItemId[]>(
    () => [...railDestinations, ...(partition.more ? (['more'] as const) : [])],
    [partition.more, railDestinations]
  )
  const renderedKey = renderedItems.join(',')
  const [lastFocusedItem, setLastFocusedItem] = useState<AppRailItemId | null>(null)
  const tabStopItem =
    lastFocusedItem && renderedItems.includes(lastFocusedItem)
      ? lastFocusedItem
      : activeItem && renderedItems.includes(activeItem)
        ? activeItem
        : renderedItems[0]
  const renderedItemsRef = useRef(renderedItems)
  useLayoutEffect(() => {
    renderedItemsRef.current = renderedItems
  })
  useLayoutEffect(() => {
    const owner = transitionOwnerRef.current
    transitionOwnerRef.current = null
    if (!owner) {
      return
    }
    const frame = requestAnimationFrame(() => {
      const active = document.activeElement
      if (active && active !== document.body && active.isConnected) {
        return
      }
      const rendered = renderedItemsRef.current
      const home = rendered.includes(owner)
        ? owner
        : rendered.includes('more')
          ? 'more'
          : rendered[0]
      if (home) {
        toolbarRef.current
          ?.querySelector<HTMLElement>(`[data-app-rail-item="${home}"]`)
          ?.focus({ preventScroll: true })
      }
    })
    return () => cancelAnimationFrame(frame)
  }, [renderedKey])
  const { handleKeyDown, handleFocus } = useAppRailToolbarInput({
    toolbarRef,
    horizontal: true,
    onFocusItem: setLastFocusedItem
  })

  if (!appRailVisible || renderedItems.length === 0) {
    return null
  }

  const toolsLabel = t('appRail.toolsLabel', 'App tools')
  const workGroupLabel = t('appRail.workGroup', 'Activity and work')
  const toolsGroupLabel = t('appRail.toolsGroup', 'Global tools')
  const destinationLabel = (id: AppRailDestinationId): string => appRailDestinationLabel(id, t)
  const destinationIcon = (
    id: AppRailDestinationId,
    size: number,
    strokeWidth?: number
  ): React.ReactNode => {
    const Icon = appRailDestinationIcons[id]
    return <Icon size={size} strokeWidth={strokeWidth} aria-hidden />
  }
  const renderDestinationItem = (id: AppRailDestinationId): React.ReactNode => (
    <RailItem key={id} tooltip={destinationLabel(id)} tooltipSide="bottom">
      <AppRailButton
        itemId={id}
        icon={destinationIcon(id, APP_RAIL_ICON_SIZE, APP_RAIL_ICON_STROKE_WIDTH)}
        label={destinationLabel(id)}
        active={id === currentDestination}
        tabStop={tabStopItem === id}
        onClick={() => activateRailDestination(id)}
      />
    </RailItem>
  )
  const overflowItem = partition.more ? (
    <AppRailMoreMenu
      horizontal
      tabStop={tabStopItem === 'more'}
      customizeRows={[]}
      destinations={foldedDestinations.map((id) => ({
        id,
        label: destinationLabel(id),
        icon: destinationIcon(id, 14),
        current: id === currentDestination,
        ownsFocusOnOpen: id === 'automations',
        onSelect: () => activateRailDestination(id)
      }))}
    />
  ) : null
  const groupClass = 'flex items-center gap-2'

  return (
    <div data-sidebar-app-rail="" className="flex min-w-0 items-center">
      <div
        ref={attachToolbar}
        role="toolbar"
        aria-orientation="horizontal"
        aria-label={toolsLabel}
        className="flex min-w-0 flex-1 items-center gap-2 overflow-hidden"
        onKeyDownCapture={handleKeyDown}
        onFocus={handleFocus}
      >
        <div role="group" aria-label={workGroupLabel} className={groupClass}>
          {primaryDestinations.map(renderDestinationItem)}
          {hasGlobalTools ? null : overflowItem}
        </div>
        {hasGlobalTools ? (
          <>
            <AppRailDivider />
            <div role="group" aria-label={toolsGroupLabel} className={groupClass}>
              {globalDestinations.map(renderDestinationItem)}
              {overflowItem}
            </div>
          </>
        ) : null}
      </div>
    </div>
  )
}
