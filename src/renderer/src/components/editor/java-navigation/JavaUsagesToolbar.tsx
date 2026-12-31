import { ChevronDown, Layers, Search, X } from 'lucide-react'
import { ReadAccess, WriteAccess } from '@/assets/idea-actions/java'
import type { RefObject } from 'react'
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem
} from '@/components/ui/dropdown-menu'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { JAVA_USAGES_SCOPES, type JavaUsagesScope } from './JavaUsagesModel'
import { JAVA_USAGES_SCOPE_LABELS } from './JavaUsagesLabels'

export function JavaUsagesToolbar({
  scope,
  originPath,
  onScopeChange,
  showRead,
  showWrite,
  onToggleAccess,
  query,
  onQueryChange,
  searchInputRef
}: {
  scope: JavaUsagesScope
  originPath: string | null
  onScopeChange: (scope: JavaUsagesScope) => void
  showRead: boolean
  showWrite: boolean
  onToggleAccess: (which: 'read' | 'write') => void
  query: string
  onQueryChange: (value: string) => void
  searchInputRef: RefObject<HTMLInputElement | null>
}): React.JSX.Element {
  const t = useTranslate()
  const scopeLabel = (value: JavaUsagesScope): string => {
    const label = JAVA_USAGES_SCOPE_LABELS[value]
    return t(label.key, label.fallback)
  }
  const readLabel = t('components.javaNavigation.usagesPopup.showRead', 'Show read access')
  const writeLabel = t('components.javaNavigation.usagesPopup.showWrite', 'Show write access')
  const scopeLabelText = t('components.javaNavigation.usagesPopup.scope.label', 'Scope')
  const searchLabel = t('components.javaNavigation.usagesPopup.search', 'Search usages')
  const searchPlaceholder = t(
    'components.javaNavigation.usagesPopup.searchPlaceholder',
    'Search usages…'
  )
  const clearSearchLabel = t('components.javaNavigation.usagesPopup.clearSearch', 'Clear search')

  return (
    <div
      role="toolbar"
      aria-label={t('components.javaNavigation.usagesPopup.toolbar', 'Filter usages')}
      data-testid="java-usages-toolbar"
      className="flex shrink-0 flex-wrap items-center gap-x-1.5 gap-y-1 border-y border-border/60 px-2.5 py-1.5"
    >
      <div className="flex items-center gap-1">
        <button
          type="button"
          aria-label={readLabel}
          aria-pressed={showRead}
          title={readLabel}
          data-testid="java-usages-filter-read"
          onClick={() => onToggleAccess('read')}
          className={cn(
            'flex size-6 shrink-0 items-center justify-center rounded-full border outline-none transition-colors focus-visible:ring-1 focus-visible:ring-ring',
            showRead
              ? 'border-border bg-accent text-status-success'
              : 'border-border/60 bg-transparent text-muted-foreground/55 [--idea-icon-color:currentColor] hover:text-muted-foreground'
          )}
        >
          <ReadAccess className="size-3.5" aria-hidden />
        </button>
        <button
          type="button"
          aria-label={writeLabel}
          aria-pressed={showWrite}
          title={writeLabel}
          data-testid="java-usages-filter-write"
          onClick={() => onToggleAccess('write')}
          className={cn(
            'flex size-6 shrink-0 items-center justify-center rounded-full border outline-none transition-colors focus-visible:ring-1 focus-visible:ring-ring',
            showWrite
              ? 'border-border bg-accent text-destructive'
              : 'border-border/60 bg-transparent text-muted-foreground/55 [--idea-icon-color:currentColor] hover:text-muted-foreground'
          )}
        >
          <WriteAccess className="size-3.5" aria-hidden />
        </button>
      </div>
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-label={`${scopeLabelText}: ${scopeLabel(scope)}`}
            aria-haspopup="menu"
            title={`${scopeLabelText}: ${scopeLabel(scope)}`}
            data-testid="java-usages-scope-trigger"
            className="flex h-6 min-w-0 items-center gap-1 rounded-md px-1.5 text-xs text-foreground outline-none hover:bg-accent focus-visible:ring-1 focus-visible:ring-ring"
          >
            <Layers className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
            <span className="truncate">{scopeLabel(scope)}</span>
            <ChevronDown className="size-3 shrink-0 text-muted-foreground" aria-hidden />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="start"
          aria-label={scopeLabelText}
          data-testid="java-usages-scope-menu"
          data-java-usages-scope-menu=""
          onCloseAutoFocus={(event) => {
            event.preventDefault()
            searchInputRef.current?.focus({ preventScroll: true })
          }}
        >
          <DropdownMenuRadioGroup
            value={scope}
            onValueChange={(value) => onScopeChange(value as JavaUsagesScope)}
          >
            {JAVA_USAGES_SCOPES.map((item) => {
              const disabled = item === 'current' && !originPath
              return (
                <DropdownMenuRadioItem
                  key={item}
                  value={item}
                  disabled={disabled}
                  title={
                    disabled
                      ? t(
                          'components.javaNavigation.usagesPopup.scope.currentUnavailable',
                          'No current file'
                        )
                      : undefined
                  }
                  data-testid={`java-usages-scope-${item}`}
                >
                  {scopeLabel(item)}
                </DropdownMenuRadioItem>
              )
            })}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
      <div className="ml-auto flex min-w-0 max-w-56 flex-1 items-center justify-end @max-[620px]:order-last @max-[620px]:ml-0 @max-[620px]:max-w-none @max-[620px]:basis-full">
        <div className="relative min-w-0 flex-1">
          <Search
            className="pointer-events-none absolute top-1/2 left-2 size-3.5 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <input
            ref={searchInputRef}
            type="text"
            role="searchbox"
            aria-label={searchLabel}
            aria-controls="java-usages-results"
            placeholder={searchPlaceholder}
            value={query}
            spellCheck={false}
            autoComplete="off"
            data-testid="java-usages-search"
            onChange={(event) => onQueryChange(event.target.value)}
            className="h-6 w-full min-w-0 rounded-md border border-border/70 bg-transparent pr-6 pl-7 text-xs text-foreground outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-1 focus-visible:ring-ring"
          />
          {query && (
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              aria-label={clearSearchLabel}
              title={clearSearchLabel}
              data-testid="java-usages-search-clear"
              onClick={() => {
                onQueryChange('')
                searchInputRef.current?.focus({ preventScroll: true })
              }}
              className="absolute top-1/2 right-0.5 size-5 -translate-y-1/2 text-muted-foreground"
            >
              <X className="size-3" aria-hidden />
            </Button>
          )}
        </div>
      </div>
    </div>
  )
}
