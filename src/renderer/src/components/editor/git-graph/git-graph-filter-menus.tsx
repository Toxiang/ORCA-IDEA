import {
  forwardRef,
  useEffect,
  useMemo,
  useState,
  type ComponentProps,
  type ReactNode
} from 'react'
import { Calendar, Check, Folder, Search, User, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import {
  GIT_GRAPH_DATE_PRESETS,
  gitGraphDateRange,
  type GitGraphDatePreset
} from './git-graph-search'
import { GitGraphIconButton } from './git-graph-icon-button'

const FilterButton = forwardRef<
  HTMLButtonElement,
  ComponentProps<typeof Button> & {
    icon: ReactNode
    label: string
    active: boolean
    compact?: boolean
  }
>(function FilterButton({ icon, label, active, compact, ...props }, ref) {
  return (
    <Button
      ref={ref}
      type="button"
      variant="ghost"
      size="xs"
      aria-label={label}
      aria-pressed={active}
      title={label}
      {...props}
      className={cn(
        'h-7 max-w-[190px] shrink-0 gap-1.5 px-2 text-xs text-muted-foreground',
        active && 'bg-accent text-foreground',
        props.className
      )}
    >
      {icon}
      {compact ? null : <span className="truncate">{label}</span>}
    </Button>
  )
})

function FilterClear({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <GitGraphIconButton
      icon={X}
      label={label}
      className="-ml-1 h-6 w-5 shrink-0"
      onClick={onClick}
    />
  )
}

export function GitGraphAuthorFilter({
  author,
  authors,
  onChange,
  compact
}: {
  author?: string
  authors: readonly string[]
  onChange: (next: string | undefined) => void
  compact?: boolean
}) {
  const t = useTranslate()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  useEffect(() => {
    if (open) {
      setQuery('')
    }
  }, [open, author])
  const visibleAuthors = useMemo(() => {
    const folded = query.trim().toLowerCase()
    const filtered = folded
      ? authors.filter((name) => name.toLowerCase().includes(folded))
      : authors
    return filtered.slice(0, 80)
  }, [authors, query])
  const apply = (next: string | undefined): void => {
    onChange(next?.trim() || undefined)
    setOpen(false)
  }
  const label = author
    ? t('gitGraph.authorFilterValue', 'Author: {{name}}', { name: author })
    : t('gitGraph.authorFilter', 'Author')
  return (
    <span className="inline-flex shrink-0 items-center">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <FilterButton
            icon={<User className="size-3.5" aria-hidden="true" />}
            label={label}
            active={Boolean(author)}
            compact={compact}
          />
        </PopoverTrigger>
        <PopoverContent align="start" className="w-64 p-2">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-2 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              autoFocus
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault()
                  apply(query)
                }
              }}
              placeholder={t('gitGraph.authorFilterPlaceholder', 'Filter by author')}
              aria-label={t('gitGraph.authorFilterPlaceholder', 'Filter by author')}
              className="h-7 pl-7 text-xs"
            />
          </div>
          <div className="mt-1 max-h-60 overflow-auto scrollbar-sleek">
            {visibleAuthors.map((name) => (
              <button
                key={name}
                type="button"
                onClick={() => apply(name)}
                className="flex h-7 w-full items-center gap-1.5 rounded-sm px-1.5 text-left text-xs outline-none hover:bg-accent focus-visible:bg-accent focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
              >
                <Check
                  className={cn(
                    'size-3.5 shrink-0 text-foreground',
                    name !== author && 'invisible'
                  )}
                  aria-hidden="true"
                />
                <span className="min-w-0 truncate">{name}</span>
              </button>
            ))}
            {!visibleAuthors.length ? (
              <p className="px-1.5 py-2 text-xs text-muted-foreground">
                {t('gitGraph.noAuthors', 'No authors in loaded commits')}
              </p>
            ) : null}
          </div>
        </PopoverContent>
      </Popover>
      {author ? (
        <FilterClear
          label={t('gitGraph.clearAuthorFilter', 'Clear author filter')}
          onClick={() => onChange(undefined)}
        />
      ) : null}
    </span>
  )
}

const DATE_PRESET_KEYS: Record<GitGraphDatePreset, { key: string; fallback: string }> = {
  any: { key: 'gitGraph.dateAny', fallback: 'Any date' },
  today: { key: 'gitGraph.dateToday', fallback: 'Today' },
  '7d': { key: 'gitGraph.date7d', fallback: 'Last 7 days' },
  '30d': { key: 'gitGraph.date30d', fallback: 'Last 30 days' },
  '90d': { key: 'gitGraph.date90d', fallback: 'Last 90 days' }
}

function matchingPreset(since?: string, until?: string): GitGraphDatePreset {
  if (!since && !until) {
    return 'any'
  }
  if (until || !since) {
    return 'any'
  }
  const sinceMs = Date.parse(since)
  if (!Number.isFinite(sinceMs)) {
    return 'any'
  }
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  if (sinceMs === today.getTime()) {
    return 'today'
  }
  for (const preset of GIT_GRAPH_DATE_PRESETS) {
    if (preset === 'any' || preset === 'today') {
      continue
    }
    const days = preset === '7d' ? 7 : preset === '30d' ? 30 : 90
    const expected = Date.now() - days * 86_400_000
    if (Math.abs(sinceMs - expected) < 5 * 60_000) {
      return preset
    }
  }
  return 'any'
}

export function GitGraphDateFilter({
  since,
  until,
  onChange,
  compact
}: {
  since?: string
  until?: string
  onChange: (range: { since?: string; until?: string }) => void
  compact?: boolean
}) {
  const t = useTranslate()
  const [open, setOpen] = useState(false)
  const active = Boolean(since || until)
  const preset = matchingPreset(since, until)
  const label = active
    ? t(DATE_PRESET_KEYS[preset].key, DATE_PRESET_KEYS[preset].fallback)
    : t('gitGraph.dateFilter', 'Date')
  return (
    <span className="inline-flex shrink-0 items-center">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <FilterButton
            icon={<Calendar className="size-3.5" aria-hidden="true" />}
            label={label}
            active={active}
            compact={compact}
          />
        </PopoverTrigger>
        <PopoverContent align="start" className="w-48 p-1">
          {GIT_GRAPH_DATE_PRESETS.map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => {
                onChange(gitGraphDateRange(item))
                setOpen(false)
              }}
              className="flex h-7 w-full items-center gap-1.5 rounded-sm px-1.5 text-left text-xs outline-none hover:bg-accent focus-visible:bg-accent focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
            >
              <Check
                className={cn('size-3.5 shrink-0', preset !== item && 'invisible')}
                aria-hidden="true"
              />
              <span>{t(DATE_PRESET_KEYS[item].key, DATE_PRESET_KEYS[item].fallback)}</span>
            </button>
          ))}
        </PopoverContent>
      </Popover>
      {active ? (
        <FilterClear
          label={t('gitGraph.clearDateFilter', 'Clear date filter')}
          onClick={() => onChange({})}
        />
      ) : null}
    </span>
  )
}

export function GitGraphPathFilter({
  path,
  onChange,
  compact
}: {
  path?: string
  onChange: (next: string | undefined) => void
  compact?: boolean
}) {
  const t = useTranslate()
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState(path ?? '')
  useEffect(() => {
    if (open) {
      setDraft(path ?? '')
    }
  }, [open, path])
  const apply = (): void => {
    onChange(draft.trim() || undefined)
    setOpen(false)
  }
  const label = path
    ? t('gitGraph.pathFilterValue', 'Path: {{path}}', { path })
    : t('gitGraph.pathFilter', 'Paths')
  return (
    <span className="inline-flex shrink-0 items-center">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <FilterButton
            icon={<Folder className="size-3.5" aria-hidden="true" />}
            label={label}
            active={Boolean(path)}
            compact={compact}
          />
        </PopoverTrigger>
        <PopoverContent align="start" className="w-72 space-y-2 p-2">
          <Input
            autoFocus
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault()
                apply()
              }
            }}
            placeholder={t('gitGraph.pathFilterPlaceholder', 'Path, e.g. src/main')}
            aria-label={t('gitGraph.pathFilterPlaceholder', 'Path, e.g. src/main')}
            className="h-7 text-xs"
          />
          <div className="flex justify-end gap-1">
            <Button
              type="button"
              variant="ghost"
              size="xs"
              onClick={() => {
                setDraft('')
                onChange(undefined)
                setOpen(false)
              }}
            >
              {t('gitGraph.clearPathFilter', 'Clear path filter')}
            </Button>
            <Button type="button" size="xs" onClick={apply}>
              {t('gitGraph.applyFilter', 'Apply')}
            </Button>
          </div>
        </PopoverContent>
      </Popover>
      {path ? (
        <FilterClear
          label={t('gitGraph.clearPathFilter', 'Clear path filter')}
          onClick={() => onChange(undefined)}
        />
      ) : null}
    </span>
  )
}
