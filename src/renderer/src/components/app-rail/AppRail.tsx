import { appStoreActions } from '@/store/actions'
import React, { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { OrcaWorkspaceIcon } from '@/components/icons/OrcaSpecialIcons'
import { useAppStore } from '@/store/index'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { useTranslate } from '@/i18n/use-translate'
import { useHelpMenuController } from '@/components/sidebar/chrome/help-menu-controller'
import { useSetupGuideProgressSnapshot } from '@/components/setup-guide/setup-guide-progress-snapshot'
import { WORKSPACE_LIST_REGION_ID, selectAppRailAutoHide } from './app-rail-layout'
import { AppRailFrame } from './AppRailFrame'
import { activateListRailItem, navigateFromRail } from './app-rail-navigation'
import {
  decodeRailListState,
  selectRailListState,
  selectRevealCurrentShown
} from './app-rail-list-state'
import { ActivityRailButton } from './ActivityRailButton'
import { RevealCurrentRailButton } from './RevealCurrentRailButton'
import { WorkspaceBoardRailButton } from './WorkspaceBoardRailButton'
import { isWorkspaceBoardAvailable } from '../../../../shared/settings/workspace-board-availability'
import {
  APP_RAIL_ICON_SIZE,
  APP_RAIL_ICON_STROKE_WIDTH,
  APP_RAIL_ITEM_ATTRIBUTE,
  AppRailButton,
  RailItem,
  type AppRailItemId
} from './AppRailButton'
import { AppRailMoreMenu, useAppRailSlotCapacity } from './AppRailMoreMenu'
import { AppRailCustomizeMenu } from './AppRailCustomizeMenu'
import { AppRailAccountMenu } from './AppRailAccountMenu'
import { APP_RAIL_HORIZONTAL_SLOT_PX, partitionAppRail } from './app-rail-overflow'
import { AppRailDivider } from './AppRailDivider'
import { railItemOwningFocus } from './app-rail-focus-ownership'
import { buildAppRailCustomizeRows } from './build-app-rail-customize-rows'
import { useAppRailToolbarInput } from './use-app-rail-toolbar-input'
import { useWorkspaceListRegionPresent } from './workspace-list-region-presence'
import {
  APP_RAIL_DESTINATION_IDS,
  activateRailDestination,
  selectCurrentRailDestination,
  selectShownRailDestinationsKey,
  shownRailDestinationsFromKey,
  type AppRailDestinationId
} from './app-rail-destinations'
import { getTitlebarSidebarToggle } from '@/app-shell/chrome/titlebar-sidebar-toggle-ref'
import { isWebClientLocation } from '@/app-shell/platform/web-client-location'
import { appRailDestinationIcons, appRailDestinationLabel } from './app-rail-destination-display'

const GLOBAL_RAIL_TOOL_IDS: ReadonlySet<AppRailDestinationId> = new Set(['plugins', 'mobile'])

/** Icon-only app navigation below the left titlebar; one tab stop, arrow keys move within it. */
export function AppRail({
  listVisible,
  style,
  horizontal = false
}: {
  listVisible: boolean
  style?: React.CSSProperties
  horizontal?: boolean
}): React.JSX.Element {
  const t = useTranslate()
  const railListState = useAppStore(selectRailListState)
  const { workspacesActive, activityActive, listShowsWorkspaces, activityInbox } =
    decodeRailListState(railListState)
  const activeView = useAppStoreKey('activeView')
  const settingsActive = activeView === 'settings'
  const skillsPageAvailable = useAppStoreKey(
    'settings',
    (settings) => settings?.skillsPageAvailable === true
  )
  const workspaceBoardAvailable = useAppStoreKey('settings', isWorkspaceBoardAvailable)
  const autoHide = useAppStore(selectAppRailAutoHide)
  const shownDestinationsKey = useAppStore(selectShownRailDestinationsKey)
  const currentDestination = useAppStore(selectCurrentRailDestination)
  const listRegionPresent = useWorkspaceListRegionPresent()
  const setupProgress = useSetupGuideProgressSnapshot()
  // The account menu's Milestones row and ring read the app-wide setup reading; the rail runs no setup checks itself.
  const milestones = useMemo(
    () =>
      setupProgress?.ready && setupProgress.done < setupProgress.total
        ? { done: setupProgress.done, total: setupProgress.total }
        : null,
    [setupProgress]
  )
  // Milestones sits at the top of the account menu, so Help's own list leaves it out; the menu has its own groups, so
  // Help's rows come grouped. The rail owns the controller so its feedback dialog outlives the account menu closing.
  const help = useHelpMenuController(null, 'grouped')
  const showAccount = !horizontal
  // Hidden destinations are left out before partitioning; hidden is never folded.
  const availableDestinations = APP_RAIL_DESTINATION_IDS.filter(
    (id) => (id !== 'plugins' || !isWebClientLocation()) && (id !== 'skills' || skillsPageAvailable)
  )
  const hasGlobalTools =
    horizontal && availableDestinations.some((id) => GLOBAL_RAIL_TOOL_IDS.has(id))
  const dividers = hasGlobalTools ? 1 : 0
  const toolbarRef = useRef<HTMLDivElement | null>(null)
  const [toolbar, setToolbar] = useState<HTMLDivElement | null>(null)
  // Why stable: a new ref callback each render makes React detach (null) and reattach it, and those two setToolbar
  // calls schedule an extra rail render per update when the compiler is off (ORCA_REACT_COMPILER=0).
  const attachToolbar = useCallback((node: HTMLDivElement | null) => {
    toolbarRef.current = node
    setToolbar(node)
  }, [])
  // Focus ownership sampled at the moment a fold/unfold is about to commit; only that transition may recover it.
  const transitionOwnerRef = useRef<AppRailItemId | null>(null)
  const capacity = useAppRailSlotCapacity(
    toolbar,
    horizontal,
    () => {
      transitionOwnerRef.current = toolbarRef.current
        ? railItemOwningFocus(toolbarRef.current)
        : null
    },
    dividers * 9
  )
  // Customize can change the shown set with its menu open; sample focus before that commits, as for a fold.
  useLayoutEffect(
    () =>
      useAppStore.subscribe((state, prev) => {
        // Leaving or entering Workspaces adds or frees Reveal current's slot, which can swap More and Customize
        // (e.g. picking a folded page from More), so it is sampled like a Customize change.
        const shownChanged =
          (state.settings !== prev.settings || state.appRailPreview !== prev.appRailPreview) &&
          selectShownRailDestinationsKey(state) !== selectShownRailDestinationsKey(prev)
        // Opening or closing the list (Mod+B) on Workspaces adds or frees that slot too. Elsewhere the list toggle moves
        // nothing on the rail, so it is not sampled (an unconsumed sample could later pull focus back to the rail).
        if (
          toolbarRef.current &&
          (shownChanged ||
            selectRevealCurrentShown(state) !== selectRevealCurrentShown(prev) ||
            selectRailListState(state) !== selectRailListState(prev))
        ) {
          // A second change before the commit must not drop the owner the first one sampled.
          transitionOwnerRef.current =
            railItemOwningFocus(toolbarRef.current) ?? transitionOwnerRef.current
        }
      }),
    []
  )
  const shownDestinations = horizontal
    ? availableDestinations
    : shownRailDestinationsFromKey(shownDestinationsKey)
  // Reveal current sits above the account button only while the Workspaces list is in front (its rows are what it
  // scrolls to). Like Activity, it never folds, so each takes one slot before partitioning.
  const revealCurrentShown = !horizontal && workspacesActive && listVisible
  // The board is a drawer off the Workspaces list, so its toggle shows under the same condition.
  const workspaceBoardShown = !horizontal && revealCurrentShown && workspaceBoardAvailable
  const fixedExtraSlots =
    (activityInbox ? 1 : 0) + (revealCurrentShown ? 1 : 0) + (workspaceBoardShown ? 1 : 0)
  const partition = partitionAppRail(
    shownDestinations.length,
    Math.max(0, capacity - fixedExtraSlots),
    !horizontal,
    showAccount,
    !horizontal
  )
  const railDestinations = shownDestinations.slice(0, partition.shownDestinations)
  const foldedDestinations = shownDestinations.slice(partition.shownDestinations)
  const primaryDestinations = railDestinations.filter((id) => !GLOBAL_RAIL_TOOL_IDS.has(id))
  const globalDestinations = railDestinations.filter((id) => GLOBAL_RAIL_TOOL_IDS.has(id))
  const destinationActive = (id: AppRailDestinationId): boolean => id === currentDestination

  const renderedItems: AppRailItemId[] = [
    ...(!horizontal ? (['workspaces'] as const) : []),
    ...(activityInbox ? (['activity'] as const) : []),
    ...railDestinations,
    ...(partition.more ? (['more'] as const) : horizontal ? [] : (['customize'] as const)),
    ...(revealCurrentShown ? (['revealCurrent'] as const) : []),
    ...(workspaceBoardShown ? (['workspaceBoard'] as const) : []),
    ...(showAccount ? (['account'] as const) : [])
  ]
  const shownCurrentDestination =
    currentDestination && shownDestinations.includes(currentDestination) ? currentDestination : null
  const activeItem: AppRailItemId | null =
    !horizontal && workspacesActive
      ? 'workspaces'
      : activityActive
        ? 'activity'
        : shownCurrentDestination
          ? railDestinations.includes(shownCurrentDestination)
            ? shownCurrentDestination
            : 'more'
          : !horizontal && settingsActive
            ? 'account'
            : null
  const [lastFocusedItem, setLastFocusedItem] = useState<AppRailItemId | null>(null)
  const tabStopItem =
    lastFocusedItem && renderedItems.includes(lastFocusedItem)
      ? lastFocusedItem
      : activeItem && renderedItems.includes(activeItem)
        ? activeItem
        : renderedItems[0]

  const renderedKey = renderedItems.join(',')
  const renderedItemsRef = useRef(renderedItems)
  // An owner whose recovery frame has not run yet; a change that cancels the frame must hand it to the next one.
  const pendingRecoveryOwnerRef = useRef<AppRailItemId | null>(null)
  useLayoutEffect(() => {
    renderedItemsRef.current = renderedItems
  })
  // If the transition removed the focused button or its open menu, focus its new home: the button itself if it is
  // still rendered, else the "…" slot (More it folded into, or Customize/More swapping forms). Connected focus stays.
  useLayoutEffect(() => {
    const owner = transitionOwnerRef.current ?? pendingRecoveryOwnerRef.current
    transitionOwnerRef.current = null
    pendingRecoveryOwnerRef.current = owner
    if (!owner) {
      return
    }
    const frame = requestAnimationFrame(() => {
      pendingRecoveryOwnerRef.current = null
      const active = document.activeElement
      if (active && active !== document.body && active.isConnected) {
        return
      }
      const rendered = renderedItemsRef.current
      const home = rendered.includes(owner)
        ? owner
        : rendered.includes('more')
          ? 'more'
          : horizontal
            ? (rendered[0] ?? 'more')
            : 'customize'
      toolbarRef.current
        ?.querySelector<HTMLElement>(`[${APP_RAIL_ITEM_ATTRIBUTE}="${home}"]`)
        ?.focus({ preventScroll: true })
    })
    return () => cancelAnimationFrame(frame)
    // The shown set and the list state are deps so a sample taken for a change that moved nothing on the rail is
    // consumed, not kept for a later unrelated transition.
  }, [renderedKey, shownDestinationsKey, railListState, horizontal])

  // Turning the experiment off unmounts the rail (cleanup runs before its nodes leave the DOM): if a rail button or a
  // menu opened from one has focus, hand it to the titlebar's sidebar toggle, else blur. Other focus is untouched.
  useLayoutEffect(() => {
    const ownedToolbar = toolbarRef.current
    return () => {
      if (!ownedToolbar || railItemOwningFocus(ownedToolbar) === null) {
        return
      }
      const fallback = getTitlebarSidebarToggle()
      if (fallback) {
        fallback.focus({ preventScroll: true })
      } else {
        const active = document.activeElement
        if (active instanceof HTMLElement) {
          active.blur()
        }
      }
    }
  }, [])

  const navigationLabel = t('appRail.navigationLabel', 'App navigation')
  // The toolbar inside the landmark gets its own name so screen readers don't hear "App navigation" twice.
  const toolsLabel = t('appRail.toolsLabel', 'App tools')
  const workspacesLabel = t('appRail.workspaces', 'Workspaces')
  const destinationLabel = (id: AppRailDestinationId): string => appRailDestinationLabel(id, t)
  const destinationIcon = (
    id: AppRailDestinationId,
    size: number,
    strokeWidth?: number,
    className?: string
  ): React.ReactNode => {
    const Icon = appRailDestinationIcons[id]
    return <Icon size={size} strokeWidth={strokeWidth} className={className} aria-hidden />
  }
  const customizeRows = buildAppRailCustomizeRows({
    horizontal,
    availableDestinations,
    shownDestinations,
    autoHide,
    t,
    destinationLabel,
    destinationIcon
  })
  const openSettings = appStoreActions.openSettingsPage
  const { handleKeyDown, handleFocus } = useAppRailToolbarInput({
    toolbarRef,
    horizontal,
    onFocusItem: setLastFocusedItem
  })

  const groupClass = horizontal ? 'flex items-center gap-2' : 'flex flex-col items-center gap-3.5'
  const workGroupLabel = t('appRail.workGroup', 'Activity and work')
  const toolsGroupLabel = t('appRail.toolsGroup', 'Global tools')
  const workspacesItem = (
    <RailItem tooltip={workspacesLabel}>
      <AppRailButton
        itemId="workspaces"
        icon={<OrcaWorkspaceIcon size={APP_RAIL_ICON_SIZE} aria-hidden />}
        label={workspacesLabel}
        active={workspacesActive}
        // Expansion describes only the content actually in the list column.
        aria-expanded={listShowsWorkspaces ? listVisible : undefined}
        aria-controls={
          listShowsWorkspaces && listRegionPresent ? WORKSPACE_LIST_REGION_ID : undefined
        }
        tabStop={tabStopItem === 'workspaces'}
        onClick={() => navigateFromRail(() => activateListRailItem(useAppStore, 'workspaces'))}
      />
    </RailItem>
  )
  const activityItem = activityInbox ? (
    <ActivityRailButton
      active={activityActive}
      expanded={listShowsWorkspaces ? undefined : listVisible}
      controls={!listShowsWorkspaces && listRegionPresent ? WORKSPACE_LIST_REGION_ID : undefined}
      tabStop={tabStopItem === 'activity'}
      onClick={() => navigateFromRail(() => activateListRailItem(useAppStore, 'activity'))}
    />
  ) : null
  const renderDestinationItems = (ids: readonly AppRailDestinationId[]): React.ReactNode =>
    ids.map((id) => (
      <RailItem key={id} tooltip={destinationLabel(id)}>
        <AppRailButton
          itemId={id}
          icon={destinationIcon(id, APP_RAIL_ICON_SIZE, APP_RAIL_ICON_STROKE_WIDTH)}
          label={destinationLabel(id)}
          active={destinationActive(id)}
          tabStop={tabStopItem === id}
          onClick={() => activateRailDestination(id)}
        />
      </RailItem>
    ))
  const overflowItem = partition.more ? (
    <AppRailMoreMenu
      horizontal={horizontal}
      tabStop={tabStopItem === 'more'}
      customizeRows={customizeRows}
      destinations={foldedDestinations.map((id) => ({
        id,
        label: destinationLabel(id),
        icon: destinationIcon(id, 14),
        current: destinationActive(id),
        // Automations focuses its own title when opened.
        ownsFocusOnOpen: id === 'automations',
        onSelect: () => activateRailDestination(id)
      }))}
    />
  ) : horizontal ? null : (
    <AppRailCustomizeMenu rows={customizeRows} tabStop={tabStopItem === 'customize'} />
  )
  const accountMenu = showAccount ? (
    <AppRailAccountMenu
      help={help}
      milestones={milestones}
      settingsActive={settingsActive}
      onOpenSettings={openSettings}
      tabStop={tabStopItem === 'account'}
    />
  ) : null
  const toolbarContent = (
    <div
      ref={attachToolbar}
      role="toolbar"
      aria-orientation={horizontal ? 'horizontal' : 'vertical'}
      aria-label={toolsLabel}
      className={
        horizontal
          ? 'flex min-w-0 flex-1 items-center gap-2 overflow-x-auto overflow-y-hidden px-1 py-0.5 [scrollbar-width:none]'
          : 'flex min-h-0 flex-1 flex-col items-center justify-between overflow-hidden pt-2 pb-1'
      }
      onKeyDownCapture={handleKeyDown}
      onFocus={handleFocus}
    >
      {horizontal ? (
        <>
          <div role="group" aria-label={workGroupLabel} className={groupClass}>
            {activityItem}
            {renderDestinationItems(primaryDestinations)}
            {hasGlobalTools ? null : overflowItem}
          </div>
          {hasGlobalTools ? (
            <>
              <AppRailDivider />
              <div role="group" aria-label={toolsGroupLabel} className={groupClass}>
                {renderDestinationItems(globalDestinations)}
                {overflowItem}
              </div>
            </>
          ) : null}
        </>
      ) : (
        <>
          <div className={groupClass}>
            {workspacesItem}
            {activityItem}
            {renderDestinationItems(railDestinations)}
            {overflowItem}
          </div>
          <div className={groupClass}>
            {revealCurrentShown ? (
              <RevealCurrentRailButton tabStop={tabStopItem === 'revealCurrent'} />
            ) : null}
            {workspaceBoardShown ? (
              <WorkspaceBoardRailButton tabStop={tabStopItem === 'workspaceBoard'} />
            ) : null}
            {accountMenu}
          </div>
        </>
      )}
      {/* Rendered outside the account menu so Send Feedback's dialog survives the menu closing. */}
      {help.dialog}
    </div>
  )
  return horizontal ? (
    <nav
      aria-label={navigationLabel}
      data-app-top-navigation=""
      className="group/rail titlebar-no-drag flex min-w-0"
      style={{
        width:
          (fixedExtraSlots + shownDestinations.length) * APP_RAIL_HORIZONTAL_SLOT_PX + dividers * 9
      }}
    >
      {toolbarContent}
    </nav>
  ) : (
    <AppRailFrame
      autoHide={autoHide}
      divider={listVisible || settingsActive}
      label={navigationLabel}
      style={style}
    >
      {toolbarContent}
    </AppRailFrame>
  )
}
