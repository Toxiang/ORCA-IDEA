import { useState } from 'react'
import {
  ChevronDown,
  GitBranch,
  PanelRightClose,
  PanelRightOpen,
  RefreshCw,
  Search,
  X
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import type {
  GitHistoryItemRef,
  GitHistoryRefs
} from '../../../../../shared/git/history/git-history-types'
import { GitGraphBranchTree } from './git-graph-branch-tree'
import {
  GitGraphAuthorFilter,
  GitGraphDateFilter,
  GitGraphPathFilter
} from './git-graph-filter-menus'
import type { GitGraphHistoryFilters } from './git-graph-history-view'
import { GitGraphIconButton } from './git-graph-icon-button'

export type GitGraphToolbarProps = {
  filter: GitHistoryRefs
  supported?: boolean
  currentRef?: GitHistoryItemRef
  refs: GitHistoryItemRef[]
  refsLoading: boolean
  refsCapable: boolean | null
  refsError?: string
  onChangeFilter: (next: GitHistoryRefs) => void
  query: string
  onQueryChange: (value: string) => void
  filters: GitGraphHistoryFilters
  onFiltersChange: (next: GitGraphHistoryFilters) => void
  authors: readonly string[]
  loading: boolean
  narrow: boolean
  detailsOpen: boolean
  onToggleDetails: () => void
  onRefresh: () => void
}

function filterName(id: string): string {
  for (const prefix of ['refs/heads/', 'refs/remotes/', 'refs/tags/']) {
    if (id.startsWith(prefix)) {
      return id.slice(prefix.length)
    }
  }
  return id
}

export function GitGraphToolbar({
  filter,
  supported,
  currentRef,
  refs,
  refsLoading,
  refsCapable,
  refsError,
  onChangeFilter,
  query,
  onQueryChange,
  filters,
  onFiltersChange,
  authors,
  loading,
  narrow,
  detailsOpen,
  onToggleDetails,
  onRefresh
}: GitGraphToolbarProps) {
  const t = useTranslate()
  const [branchOpen, setBranchOpen] = useState(false)
  const selectedCount = Array.isArray(filter) ? filter.length : 0
  const branchLabel =
    filter === 'all'
      ? t('gitGraph.allBranches', 'All branches')
      : filter === 'head'
        ? t('gitGraph.branchFilterValue', 'Branch: {{value}}', {
            value: currentRef?.name ?? t('gitGraph.currentBranch', 'Current branch')
          })
        : selectedCount === 1
          ? t('gitGraph.branchFilterValue', 'Branch: {{value}}', {
              value: refs.find((ref) => ref.id === filter[0])?.name ?? filterName(filter[0]!)
            })
          : t('gitGraph.branchCount', '{{count}} branches', { count: selectedCount })
  const searchLabel = t('gitGraph.searchCommits', 'Text or hash')
  const DetailsIcon = detailsOpen ? PanelRightClose : PanelRightOpen
  return (
    <div
      className="flex h-10 shrink-0 items-center gap-1 border-b border-border bg-background px-2"
      data-testid="git-graph-toolbar"
    >
      <div className="relative min-w-[110px] max-w-64 flex-1">
        <Search
          className="pointer-events-none absolute left-2 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <Input
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              onQueryChange('')
            }
          }}
          placeholder={searchLabel}
          aria-label={searchLabel}
          data-testid="git-graph-search"
          className="h-7 pr-7 pl-7 text-xs"
        />
        {query ? (
          <GitGraphIconButton
            icon={X}
            label={t('gitGraph.clearSearch', 'Clear text filter')}
            className="absolute right-1 top-1/2 h-5 w-5 -translate-y-1/2"
            onClick={() => onQueryChange('')}
          />
        ) : null}
      </div>
      <span className="inline-flex min-w-0 shrink items-center">
        <Popover open={branchOpen} onOpenChange={setBranchOpen}>
          <PopoverTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="xs"
              aria-label={branchLabel}
              className={cn(
                'h-7 min-w-0 max-w-[200px] gap-1.5 px-2 text-xs text-muted-foreground',
                filter !== 'all' && 'bg-accent text-foreground'
              )}
            >
              <GitBranch className="size-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">{branchLabel}</span>
              <ChevronDown className="size-3 shrink-0 opacity-70" aria-hidden="true" />
            </Button>
          </PopoverTrigger>
          <PopoverContent align="start" className="p-0" data-testid="git-graph-branch-picker">
            <GitGraphBranchTree
              refs={refs}
              currentRef={currentRef}
              filter={filter}
              onChange={onChangeFilter}
              loading={refsLoading}
              error={refsError}
              capable={refsCapable}
              onPicked={() => setBranchOpen(false)}
              className="h-[min(420px,70vh)] w-72"
            />
          </PopoverContent>
        </Popover>
        {filter !== 'all' ? (
          <GitGraphIconButton
            icon={X}
            label={t('gitGraph.clearBranchFilter', 'Show all branches')}
            className="-ml-1 h-6 w-5 shrink-0"
            onClick={() => onChangeFilter('all')}
          />
        ) : null}
      </span>
      <GitGraphAuthorFilter
        author={filters.author}
        authors={authors}
        compact={narrow}
        onChange={(author) => onFiltersChange({ ...filters, author })}
      />
      <GitGraphDateFilter
        since={filters.since}
        until={filters.until}
        compact={narrow}
        onChange={(range) =>
          onFiltersChange({ ...filters, since: range.since, until: range.until })
        }
      />
      <GitGraphPathFilter
        path={filters.path}
        compact={narrow}
        onChange={(path) => onFiltersChange({ ...filters, path })}
      />
      {!narrow && (supported === false || refsCapable === false) ? (
        <span className="hidden min-w-0 truncate text-xs text-muted-foreground min-[1100px]:inline">
          {t('gitGraph.oldServer', "This server's Orca version shows only the current branch")}
        </span>
      ) : null}
      <div className="ml-auto flex shrink-0 items-center gap-1">
        <GitGraphIconButton
          icon={RefreshCw}
          label={t('gitGraph.refresh', 'Refresh commits')}
          variant="ghost"
          size="icon-sm"
          disabled={loading}
          iconClassName={cn(loading && 'animate-spin')}
          onClick={onRefresh}
        />
        {narrow ? (
          <GitGraphIconButton
            icon={DetailsIcon}
            label={
              detailsOpen
                ? t('gitGraph.hideDetails', 'Hide commit details')
                : t('gitGraph.showDetails', 'Show commit details')
            }
            variant="ghost"
            size="icon-sm"
            expanded={detailsOpen}
            data-testid="git-graph-details-toggle"
            onClick={onToggleDetails}
          />
        ) : null}
      </div>
    </div>
  )
}
