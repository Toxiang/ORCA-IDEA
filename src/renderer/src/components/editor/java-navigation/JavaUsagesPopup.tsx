import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent
} from 'react'
import { useTranslate } from '@/i18n/use-translate'
import {
  dismissJavaClickNavigation,
  type JavaClickNavigationMenu
} from '@/lib/editor/navigation/java-click-navigation-store'
import {
  focusJavaClickNavigationSourceEditor,
  selectJavaClickNavigationCandidate
} from '@/lib/editor/navigation/java-click-navigation-controller'
import { disambiguateJavaNavigationTitles } from '@/lib/editor/navigation/java-navigation-preview'
import { JavaUsagesRow } from './JavaUsagesRow'
import { JavaUsagesToolbar } from './JavaUsagesToolbar'
import { JAVA_USAGES_KIND_LABELS, JAVA_USAGES_SCOPE_LABELS } from './JavaUsagesLabels'
import { filterJavaUsages, nextJavaUsagesScope, type JavaUsagesScope } from './JavaUsagesModel'

const POPUP_MARGIN = 8
const POPUP_GAP = 4

function isMacPlatform(): boolean {
  return navigator.userAgent.includes('Mac')
}

export function JavaUsagesPopup({ menu }: { menu: JavaClickNavigationMenu }): React.JSX.Element {
  const t = useTranslate()
  const anchor = menu.anchor
  const originPath = menu.originPath?.trim() || null
  const declaration = menu.declaration
  const rootRef = useRef<HTMLDivElement | null>(null)
  const listRef = useRef<HTMLDivElement | null>(null)
  const searchRef = useRef<HTMLInputElement | null>(null)
  const [scope, setScope] = useState<JavaUsagesScope>('all')
  const [showRead, setShowRead] = useState(true)
  const [showWrite, setShowWrite] = useState(true)
  const [query, setQuery] = useState('')
  const [selectedIndex, setSelectedIndex] = useState(0)
  const [position, setPosition] = useState({
    left: anchor.left,
    top: anchor.bottom + POPUP_GAP
  })

  const directoryHints = useMemo(
    () =>
      disambiguateJavaNavigationTitles(
        menu.candidates.map((candidate) => candidate.relativePath),
        { worktreePath: menu.worktreePath ?? undefined }
      ),
    [menu.candidates, menu.worktreePath]
  )
  const filtered = useMemo(
    () =>
      filterJavaUsages({
        candidates: menu.candidates,
        originPath,
        worktreePath: menu.worktreePath ?? null,
        scope,
        showRead,
        showWrite,
        query
      }),
    [menu.candidates, menu.worktreePath, originPath, query, scope, showRead, showWrite]
  )
  const selectedPosition = filtered.length === 0 ? -1 : Math.min(selectedIndex, filtered.length - 1)
  const selectedItem = selectedPosition >= 0 ? filtered[selectedPosition] : undefined
  const isMac = isMacPlatform()
  const shortcutLabel = isMac ? '⌘⌥F7' : 'Ctrl+Alt+F7'

  const scopeLabelFor = useCallback(
    (value: JavaUsagesScope): string => {
      const label = JAVA_USAGES_SCOPE_LABELS[value]
      return t(label.key, label.fallback)
    },
    [t]
  )
  const kindEntry = declaration ? JAVA_USAGES_KIND_LABELS[declaration.kind] : undefined
  const kindLabel = kindEntry
    ? t(kindEntry.key, kindEntry.fallback)
    : t('components.javaNavigation.usagesPopup.memberKind.unknown', 'Symbol')
  const countLabel =
    filtered.length === menu.candidates.length
      ? menu.candidates.length === 1
        ? t('components.javaNavigation.singleUsage', '1 usage')
        : t('components.javaNavigation.usagesPopup.count', '{{count}} usages', {
            count: menu.candidates.length
          })
      : t('components.javaNavigation.usagesPopup.filteredCount', '{{shown}} of {{total}} usages', {
          shown: filtered.length,
          total: menu.candidates.length
        })
  const nextScope = nextJavaUsagesScope(scope, originPath)
  const scopeHint = t(
    'components.javaNavigation.usagesPopup.scopeHint',
    'Press {{shortcut}} again to search in “{{scope}}”',
    { shortcut: shortcutLabel, scope: scopeLabelFor(nextScope) }
  )

  const placePopup = useCallback(() => {
    const node = rootRef.current
    if (!node) {
      return
    }
    const rect = node.getBoundingClientRect()
    const maxLeft = Math.max(POPUP_MARGIN, window.innerWidth - rect.width - POPUP_MARGIN)
    const left = Math.min(Math.max(POPUP_MARGIN, anchor.left), maxLeft)
    const maxTop = Math.max(POPUP_MARGIN, window.innerHeight - rect.height - POPUP_MARGIN)
    const below = anchor.bottom + POPUP_GAP
    const above = anchor.top - rect.height - POPUP_GAP
    const preferred = below > maxTop && above >= POPUP_MARGIN ? above : below
    const top = Math.min(maxTop, Math.max(POPUP_MARGIN, preferred))
    setPosition((current) =>
      current.left === left && current.top === top ? current : { left, top }
    )
  }, [anchor.bottom, anchor.left, anchor.top])

  useLayoutEffect(() => {
    placePopup()
  }, [placePopup, filtered.length, query, scope, showRead, showWrite])
  useEffect(() => {
    window.addEventListener('resize', placePopup)
    return () => window.removeEventListener('resize', placePopup)
  }, [placePopup])
  useEffect(() => {
    searchRef.current?.focus({ preventScroll: true })
  }, [])
  useEffect(() => {
    const onPointerDown = (event: PointerEvent): void => {
      const node = rootRef.current
      if (
        node &&
        event.target instanceof Element &&
        !node.contains(event.target) &&
        !event.target.closest('[data-java-usages-scope-menu]')
      ) {
        dismissJavaClickNavigation()
      }
    }
    document.addEventListener('pointerdown', onPointerDown, true)
    return () => document.removeEventListener('pointerdown', onPointerDown, true)
  }, [])
  useEffect(() => {
    setSelectedIndex((current) => {
      if (filtered.length === 0) {
        return 0
      }
      return Math.min(current, filtered.length - 1)
    })
  }, [filtered.length])
  useEffect(() => {
    if (selectedPosition < 0) {
      return
    }
    const row = listRef.current?.children[selectedPosition] as HTMLElement | undefined
    row?.scrollIntoView?.({ block: 'nearest' })
  }, [selectedPosition, filtered])

  function toggleAccess(which: 'read' | 'write'): void {
    if (which === 'read') {
      if (!showRead) {
        setShowRead(true)
      } else if (!showWrite) {
        setShowRead(false)
        setShowWrite(true)
      } else {
        setShowRead(false)
      }
    } else if (!showWrite) {
      setShowWrite(true)
    } else if (!showRead) {
      setShowWrite(false)
      setShowRead(true)
    } else {
      setShowWrite(false)
    }
    setSelectedIndex(0)
  }

  function changeScope(next: JavaUsagesScope): void {
    setScope(next)
    setSelectedIndex(0)
  }

  function cycleScope(): void {
    changeScope(nextJavaUsagesScope(scope, originPath))
  }

  function handleKeyDown(event: ReactKeyboardEvent<HTMLDivElement>): void {
    if (event.defaultPrevented || event.nativeEvent.isComposing) {
      return
    }
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      dismissJavaClickNavigation()
      setTimeout(() => focusJavaClickNavigationSourceEditor(), 0)
      return
    }
    const primary = isMac ? event.metaKey : event.ctrlKey
    const secondaryPrimary = isMac ? event.ctrlKey : event.metaKey
    if (
      primary &&
      !secondaryPrimary &&
      event.altKey &&
      !event.shiftKey &&
      (event.key === 'F7' || event.code === 'F7')
    ) {
      event.preventDefault()
      event.stopPropagation()
      cycleScope()
      return
    }
    const target = event.target instanceof Element ? event.target : null
    if (target?.closest('[data-java-usages-scope-menu]')) {
      return
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      event.stopPropagation()
      if (filtered.length > 0) {
        setSelectedIndex((selectedPosition + 1) % filtered.length)
      }
      return
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault()
      event.stopPropagation()
      if (filtered.length > 0) {
        setSelectedIndex((selectedPosition - 1 + filtered.length) % filtered.length)
      }
      return
    }
    if (event.key === 'Enter') {
      if (target?.closest('button')) {
        return
      }
      if (selectedItem) {
        event.preventDefault()
        event.stopPropagation()
        selectJavaClickNavigationCandidate(selectedItem.index)
      }
    }
  }

  return (
    <>
      <span
        aria-hidden
        tabIndex={-1}
        className="pointer-events-none fixed size-px opacity-0"
        style={{ left: anchor.left, top: anchor.bottom + 1 }}
        data-testid="java-click-navigation-anchor"
      />
      <div
        ref={rootRef}
        role="dialog"
        aria-modal="false"
        aria-label={`${t('components.javaNavigation.panelUsages', 'Find Usages')}: ${menu.symbolName}`}
        style={{ left: position.left, top: position.top }}
        data-testid="java-click-navigation-menu"
        data-java-navigation-mode="usages"
        data-java-usages-popup=""
        data-java-usages-scope={scope}
        data-java-usages-total={menu.candidates.length}
        data-java-usages-shown={filtered.length}
        onKeyDown={handleKeyDown}
        className="@container fixed z-[70] flex max-h-[min(420px,calc(100vh-1rem))] w-[min(800px,calc(100vw-1rem))] min-w-[min(320px,calc(100vw-1rem))] flex-col overflow-hidden rounded-xl border border-border bg-popover text-popover-foreground shadow-floating"
      >
        <div data-testid="java-usages-popup" className="flex min-h-0 min-w-0 flex-1 flex-col">
          <div
            className="flex shrink-0 items-start justify-between gap-2 px-3 pt-2 pb-1.5"
            data-testid="java-navigation-header"
          >
            <div className="min-w-0 flex-1">
              <div className="min-w-0 truncate text-sm leading-5">
                <span className="font-semibold text-foreground" data-testid="java-navigation-kind">
                  {kindLabel}
                </span>{' '}
                <span
                  className="font-semibold text-foreground"
                  title={menu.symbolName}
                  data-testid="java-navigation-title"
                >
                  {menu.symbolName}
                </span>
                {declaration?.owner ? (
                  <span className="font-normal text-muted-foreground">
                    {' '}
                    {t('components.javaNavigation.usagesPopup.of', 'of')}{' '}
                    <span
                      className="text-callout-note"
                      title={declaration.owner}
                      data-testid="java-usages-owner"
                    >
                      {declaration.owner}
                    </span>
                  </span>
                ) : null}
              </div>
              <span
                data-testid="java-click-navigation-source"
                className={menu.source === 'syntax' ? 'text-2xs text-muted-foreground' : 'sr-only'}
              >
                {menu.sourceLabel}
              </span>
            </div>
            <span
              className="shrink-0 text-xs leading-5 tabular-nums text-muted-foreground"
              data-testid="java-navigation-count"
            >
              {countLabel}
            </span>
          </div>
          <JavaUsagesToolbar
            scope={scope}
            originPath={originPath}
            onScopeChange={changeScope}
            showRead={showRead}
            showWrite={showWrite}
            onToggleAccess={toggleAccess}
            query={query}
            onQueryChange={(value) => {
              setQuery(value)
              setSelectedIndex(0)
            }}
            searchInputRef={searchRef}
          />
          <div
            ref={listRef}
            id="java-usages-results"
            role="listbox"
            aria-label={t('components.javaNavigation.usagesPopup.results', 'Usages of {{symbol}}', {
              symbol: menu.symbolName
            })}
            data-testid="java-navigation-results"
            className="scrollbar-sleek min-h-0 min-w-0 flex-auto overflow-y-auto px-1 py-1"
          >
            {filtered.length === 0 ? (
              <p
                role="status"
                data-testid="java-usages-empty"
                className="px-2 py-4 text-center text-xs text-muted-foreground"
              >
                {t('components.javaNavigation.usagesPopup.empty', 'No matching usages')}
              </p>
            ) : (
              filtered.map((item, listIndex) => (
                <JavaUsagesRow
                  key={item.candidate.id}
                  candidate={item.candidate}
                  originalIndex={item.index}
                  symbolName={menu.symbolName}
                  worktreePath={menu.worktreePath ?? undefined}
                  directoryHint={directoryHints.get(item.candidate.relativePath)}
                  access={item.access}
                  selected={listIndex === selectedPosition}
                  onJump={() => selectJavaClickNavigationCandidate(item.index)}
                />
              ))
            )}
          </div>
          <footer
            className="flex shrink-0 items-center gap-2 border-t border-border/60 px-2.5 py-1.5 text-2xs text-muted-foreground"
            data-testid="java-usages-footer"
          >
            <span className="min-w-0 truncate">{scopeHint}</span>
          </footer>
        </div>
      </div>
    </>
  )
}
