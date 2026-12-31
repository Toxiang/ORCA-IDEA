import type { FocusEvent, KeyboardEvent, RefObject } from 'react'
import { APP_RAIL_ITEM_ATTRIBUTE, isAppRailItemId, type AppRailItemId } from './AppRailButton'
import { nextAppRailFocusIndex } from './app-rail-roving-focus'

export function useAppRailToolbarInput({
  toolbarRef,
  horizontal,
  onFocusItem
}: {
  toolbarRef: RefObject<HTMLDivElement | null>
  horizontal: boolean
  onFocusItem: (item: AppRailItemId) => void
}): {
  handleKeyDown: (event: KeyboardEvent<HTMLDivElement>) => void
  handleFocus: (event: FocusEvent<HTMLDivElement>) => void
} {
  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    const items = Array.from(
      toolbarRef.current?.querySelectorAll<HTMLElement>(`[${APP_RAIL_ITEM_ATTRIBUTE}]`) ?? []
    )
    // Capture phase + preventDefault keeps Radix menu triggers from opening on ArrowDown; menu content portals but still propagates here, so only rail buttons rove.
    const target = event.target
    const index = target instanceof HTMLElement ? items.indexOf(target) : -1
    if (index === -1) {
      return
    }
    // The account button is last, so ArrowDown opens its menu (Radix's trigger key) instead of wrapping to the top.
    if (
      !horizontal &&
      event.key === 'ArrowDown' &&
      items[index].getAttribute(APP_RAIL_ITEM_ATTRIBUTE) === 'account'
    ) {
      return
    }
    const next = nextAppRailFocusIndex(event.key, index, items.length, horizontal)
    if (next === null) {
      return
    }
    event.preventDefault()
    items[next].focus()
  }

  const handleFocus = (event: FocusEvent<HTMLDivElement>): void => {
    const itemId =
      event.target instanceof HTMLElement
        ? event.target.getAttribute(APP_RAIL_ITEM_ATTRIBUTE)
        : null
    if (isAppRailItemId(itemId)) {
      onFocusItem(itemId)
    }
  }

  return { handleKeyDown, handleFocus }
}
