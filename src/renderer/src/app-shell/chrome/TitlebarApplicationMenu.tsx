import { useCallback, useEffect, useRef, useState } from 'react'
import { MoreHorizontal } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useUiLanguageRevision } from '@/i18n/use-ui-language-revision'
import { useTranslate } from '@/i18n/use-translate'
import { keepPaneFocusPressProps } from '@/lib/overlay-interaction/focus-keeping-press'
import type { ThemedAppMenuSnapshot } from '../../../../shared/ui-chrome/themed-app-menu'
import { ThemedAppMenuItems } from './themed-app-menu'

export function TitlebarApplicationMenu({
  horizontal,
  menuButtonRef
}: {
  horizontal: boolean
  menuButtonRef: React.Ref<HTMLButtonElement>
}): React.JSX.Element | null {
  const t = useTranslate()
  const languageRevision = useUiLanguageRevision()
  const label = t('auto.App.8b0b8eb54f', 'Application menu')
  const [snapshot, setSnapshot] = useState<ThemedAppMenuSnapshot>({ groups: [] })
  const [openGroupId, setOpenGroupId] = useState<string | null>(null)
  const [overflowOpen, setOverflowOpen] = useState(false)
  const fetchIdRef = useRef(0)
  const menubarRef = useRef<HTMLDivElement>(null)
  const returnFocusRef = useRef<HTMLElement | null>(null)
  const pendingInvokeRef = useRef<string | null>(null)

  const rememberPreviousFocus = useCallback((): void => {
    const active = document.activeElement
    returnFocusRef.current =
      active instanceof HTMLElement &&
      active !== document.body &&
      !active.closest('[data-app-menu-content]')
        ? active
        : null
  }, [])

  const focusPreviousTarget = useCallback((): HTMLElement | null => {
    const target = returnFocusRef.current
    if (!target || !target.isConnected || target.closest('[data-app-menu-content]')) {
      return null
    }
    target.focus({ preventScroll: true })
    return document.activeElement === target ? target : null
  }, [])

  const restorePreviousFocus = useCallback(
    (event: Event): void => {
      const target = focusPreviousTarget()
      returnFocusRef.current = null
      if (target) {
        event.preventDefault()
      }
      const pending = pendingInvokeRef.current
      pendingInvokeRef.current = null
      if (pending) {
        // Wait for the menu to close before dispatch so the restored target owns DOM focus.
        void window.api.ui.invokeAppMenuItem(pending).catch(() => {})
      }
    },
    [focusPreviousTarget]
  )

  const invokeItem = useCallback((id: string): void => {
    pendingInvokeRef.current = id
  }, [])

  const refreshSnapshot = useCallback(async () => {
    const fetchId = ++fetchIdRef.current
    try {
      const next = await window.api.ui.getAppMenuSnapshot()
      if (fetchId === fetchIdRef.current) {
        setSnapshot(next)
      }
    } catch {
      // Keep the last real menu instead of showing an empty one.
    }
  }, [])

  useEffect(() => {
    void refreshSnapshot()
  }, [languageRevision, refreshSnapshot])

  useEffect(() => {
    const onFocus = (): void => {
      void refreshSnapshot()
    }
    window.addEventListener('focus', onFocus)
    return () => window.removeEventListener('focus', onFocus)
  }, [refreshSnapshot])

  const handleGroupOpenChange = useCallback(
    (id: string, open: boolean): void => {
      if (open) {
        setOverflowOpen(false)
        setOpenGroupId(id)
        void refreshSnapshot()
        return
      }
      setOpenGroupId((current) => (current === id ? null : current))
    },
    [refreshSnapshot]
  )

  const handleOverflowOpenChange = useCallback(
    (open: boolean): void => {
      setOverflowOpen(open)
      if (open) {
        setOpenGroupId(null)
        void refreshSnapshot()
      }
    },
    [refreshSnapshot]
  )

  const handleTriggerKeyDown = (
    event: React.KeyboardEvent<HTMLButtonElement>,
    groupId: string
  ): void => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) {
      return
    }
    const triggers = Array.from(
      menubarRef.current?.querySelectorAll<HTMLButtonElement>('[data-app-menu-group]') ?? []
    )
    if (triggers.length === 0) {
      return
    }
    event.preventDefault()
    event.stopPropagation()
    const index = triggers.findIndex((trigger) => trigger.dataset.appMenuGroup === groupId)
    const nextIndex =
      event.key === 'Home'
        ? 0
        : event.key === 'End'
          ? triggers.length - 1
          : (index + (event.key === 'ArrowRight' ? 1 : -1) + triggers.length) % triggers.length
    triggers[nextIndex]?.focus()
  }

  const groups = snapshot.groups
  if (groups.length === 0) {
    return null
  }

  return (
    <>
      {horizontal ? (
        <div
          ref={menubarRef}
          role="menubar"
          aria-label={label}
          className="titlebar-no-drag flex items-center"
        >
          {groups.map((group) => (
            <DropdownMenu
              key={group.id}
              modal={false}
              open={openGroupId === group.id}
              onOpenChange={(open) => handleGroupOpenChange(group.id, open)}
            >
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  role="menuitem"
                  variant="ghost-muted"
                  size="xs-compact"
                  className="hidden min-[900px]:inline-flex data-[state=open]:bg-accent data-[state=open]:text-accent-foreground"
                  data-app-menu-group={group.id}
                  onPointerDownCapture={rememberPreviousFocus}
                  onKeyDownCapture={rememberPreviousFocus}
                  onKeyDown={(event) => handleTriggerKeyDown(event, group.id)}
                  {...keepPaneFocusPressProps}
                >
                  {group.label}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="start"
                sideOffset={4}
                className="min-w-[13rem] max-w-[min(22rem,calc(100vw-1rem))]"
                data-app-menu-content=""
                data-app-menu-group-content={group.id}
                onCloseAutoFocus={restorePreviousFocus}
              >
                <ThemedAppMenuItems items={group.items} onInvoke={invokeItem} />
              </DropdownMenuContent>
            </DropdownMenu>
          ))}
        </div>
      ) : null}
      <div className={horizontal ? 'flex min-[900px]:hidden' : 'flex'}>
        <DropdownMenu modal={false} open={overflowOpen} onOpenChange={handleOverflowOpenChange}>
          <Tooltip>
            <TooltipTrigger asChild>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="titlebar-icon-button"
                  ref={menuButtonRef}
                  aria-label={label}
                  data-app-menu-overflow=""
                  onPointerDownCapture={rememberPreviousFocus}
                  onKeyDownCapture={rememberPreviousFocus}
                  {...keepPaneFocusPressProps}
                >
                  <MoreHorizontal size={14} />
                </button>
              </DropdownMenuTrigger>
            </TooltipTrigger>
            <TooltipContent side="bottom" sideOffset={6}>
              {label}
            </TooltipContent>
          </Tooltip>
          <DropdownMenuContent
            align="start"
            sideOffset={4}
            className="w-56 max-h-[min(70vh,var(--radix-dropdown-menu-content-available-height))] overflow-y-auto"
            data-app-menu-content=""
            data-app-menu-overflow-content=""
            onCloseAutoFocus={restorePreviousFocus}
          >
            {groups.map((group) => (
              <DropdownMenuSub key={group.id}>
                <DropdownMenuSubTrigger data-app-menu-overflow-group={group.id}>
                  {group.label}
                </DropdownMenuSubTrigger>
                <DropdownMenuSubContent className="min-w-[12rem] max-w-[min(22rem,calc(100vw-1rem))]">
                  <ThemedAppMenuItems items={group.items} onInvoke={invokeItem} />
                </DropdownMenuSubContent>
              </DropdownMenuSub>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </>
  )
}
