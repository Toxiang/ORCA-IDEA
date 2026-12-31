import { getGitGraphViewport, setGitGraphViewport } from './git-graph-tab-controllers'
import { useGitCommitActionsSupport } from '@/runtime/source-control/git/git-commit-actions-capability'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useSidebarResize } from '@/hooks/useSidebarResize'
import { Loader2, RotateCcw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useGitHistoryCommitActions } from '@/components/right-sidebar/source-control/sync/use-git-history-commit-actions'
import { GitGraphModel } from './git-graph-model'
import { useGitGraphViewport } from './use-git-graph-viewport'
import { useGitGraphHistory, gitGraphFilterSupported } from './use-git-graph-history'
import { useGitGraphRefs } from './use-git-graph-refs'
import { loadMoreInView } from './git-graph-viewport-paging'
import { useGitGraphWorkspaces } from './git-graph-ref-menu'
import { GitGraphRow } from './git-graph-row'
import { GitGraphBranchTree } from './git-graph-branch-tree'
import { GitGraphToolbar } from './git-graph-toolbar'
import { GitGraphRightPanel } from './git-graph-right-panel'
import { syncGitGraphSelection, visibleGitGraphSelection } from './git-graph-selection-sync'
import { matchesGitGraphQuery } from './git-graph-search'
import { useAppStore } from '@/store'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { editorTabWorkspace } from '@/store/slices/editor/tabs/workspace-editor-files'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import { useGitGraphIdeForScope } from './use-git-graph-ide'

const sameGroup = () => undefined
const PAGE_AHEAD_ROWS = 8
const NARROW_WIDTH = 960

export function GitGraphTab({ worktreeId, tabId }: { worktreeId: string; tabId: string }) {
  const t = useTranslate()
  const rootRef = useRef<HTMLDivElement>(null)
  const [narrow, setNarrow] = useState(false)
  const [detailsOpen, setDetailsOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [authors, setAuthors] = useState<string[]>([])
  useEffect(() => {
    const root = rootRef.current
    if (!root) {
      return
    }
    const update = (): void => {
      const next = root.clientWidth < NARROW_WIDTH
      setNarrow(next)
      if (next) {
        setDetailsOpen(false)
      }
    }
    update()
    const observer = new ResizeObserver(update)
    observer.observe(root)
    return () => observer.disconnect()
  }, [])
  const placementWorkspaceId = useAppStoreKey('unifiedTabsByWorktree', (unifiedTabsByWorktree) =>
    editorTabWorkspace(unifiedTabsByWorktree, tabId)
  )
  const intlLocale = useIntlLocale()
  const history = useGitGraphHistory(worktreeId)
  const { result, scope, selectedId, revealId, controller, loading } = history
  const refs = useGitGraphRefs(worktreeId, controller.executionHostId)
  const commitActionSupport = useGitCommitActionsSupport(
    scope?.target ?? null,
    scope?.route.executionHostId ?? undefined
  )
  const workspaces = useGitGraphWorkspaces(scope)
  const [model] = useState(() => new GitGraphModel())
  const {
    rows,
    maxWidth: maxGraphWidth,
    selected,
    revealIndex
  } = model.update(result, selectedId, revealId)
  const visibleRows = useMemo(
    () => rows.filter((row) => matchesGitGraphQuery(row.historyItem, query)),
    [rows, query]
  )
  useEffect(() => {
    if (!result) {
      return
    }
    setAuthors((previous) => {
      const names = new Set(previous)
      let changed = false
      for (const item of result.items) {
        if (item.author && !names.has(item.author)) {
          names.add(item.author)
          changed = true
        }
      }
      return changed ? [...names].sort((left, right) => left.localeCompare(right)) : previous
    })
  }, [result])
  const mappedRevealIndex = useMemo(() => {
    if (revealIndex === undefined) {
      return undefined
    }
    if (!query.trim()) {
      return revealIndex
    }
    const id = rows[revealIndex]?.historyItem.id
    if (!id) {
      return undefined
    }
    const index = visibleRows.findIndex((row) => row.historyItem.id === id)
    return index === -1 ? undefined : index
  }, [query, revealIndex, rows, visibleRows])
  useEffect(() => {
    syncGitGraphSelection(selected, visibleRows, controller.select, controller.actions.cancel)
  }, [controller, selected, visibleRows])
  const [graphWidth, setGraphWidth] = useState(controller.graphWidth)
  const [draftGraphWidth, setDraftGraphWidth] = useState(graphWidth)
  const commitGraphWidth = useCallback(
    (width: number) => {
      setGitGraphViewport(controller, 'graphWidth', width)
      setGraphWidth(width)
    },
    [controller]
  )
  const minGraphWidth = 44
  const maxGraphWidthClamped = Math.max(minGraphWidth, maxGraphWidth)
  const { containerRef: graphHeader, onResizeStart } = useSidebarResize<HTMLDivElement>({
    isOpen: true,
    width: graphWidth,
    minWidth: minGraphWidth,
    maxWidth: maxGraphWidthClamped,
    deltaSign: 1,
    setWidth: commitGraphWidth,
    onDraftWidthChange: setDraftGraphWidth
  })
  const columns = narrow
    ? `${draftGraphWidth}px minmax(0,1fr)`
    : `${draftGraphWidth}px minmax(120px,1fr) 104px 126px`
  const getScrollOffset = useCallback(
    () => getGitGraphViewport(controller, 'scrollOffset'),
    [controller]
  )
  const saveScrollOffset = useCallback(
    (offset: number) => setGitGraphViewport(controller, 'scrollOffset', offset),
    [controller]
  )
  const {
    scroll: scrollRef,
    items: virtualRows,
    lastVisible: lastVisibleIndex,
    height: virtualHeight,
    onScroll,
    reveal: revealRow
  } = useGitGraphViewport(visibleRows.length, getScrollOffset, saveScrollOffset)
  const endInView =
    lastVisibleIndex >= 0 && lastVisibleIndex >= visibleRows.length - 1 - PAGE_AHEAD_ROWS
  useEffect(() => {
    if (endInView) {
      loadMoreInView(controller, result)
    }
  }, [endInView, result, loading, controller])
  useLayoutEffect(() => {
    if (mappedRevealIndex !== undefined) {
      revealRow(mappedRevealIndex)
      controller.clearReveal()
    }
  }, [mappedRevealIndex, revealRow, controller])
  const isGraphOpen = useCallback(
    () =>
      useAppStore
        .getState()
        .openFiles.some((file) => file.worktreeId === worktreeId && file.mode === 'git-graph'),
    [worktreeId]
  )
  const actions = useGitHistoryCommitActions({
    activeWorktreeId: worktreeId,
    worktreePath: scope?.worktree.path ?? null,
    activeRepoTarget: scope?.target ?? null,
    ownerConnectionId: scope?.connectionId,
    resolveSplitTargetGroupId: sameGroup,
    isSurfaceOpen: isGraphOpen,
    placementWorkspaceId
  })
  const ide = useGitGraphIdeForScope(worktreeId, scope, () => {
    refs.reload()
    void history.refresh()
  })
  const filterActive =
    Boolean(query.trim()) ||
    Boolean(
      history.filters?.author ||
      history.filters?.since ||
      history.filters?.until ||
      history.filters?.path
    ) ||
    history.filter !== 'all'
  const clearAllFilters = (): void => {
    setQuery('')
    history.setFilters({})
    if (history.filter !== 'all') {
      history.changeFilter('all')
    }
  }
  const panelSelection = visibleGitGraphSelection(selected, visibleRows)
  const toolbar = (
    <GitGraphToolbar
      filter={history.filter}
      supported={gitGraphFilterSupported(result)}
      currentRef={result?.currentRef}
      refs={refs.refs}
      refsLoading={refs.loading}
      refsCapable={refs.capable}
      refsError={refs.error}
      onChangeFilter={history.changeFilter}
      query={query}
      onQueryChange={setQuery}
      filters={history.filters ?? {}}
      onFiltersChange={history.setFilters}
      authors={authors}
      loading={loading}
      narrow={narrow}
      detailsOpen={detailsOpen}
      onToggleDetails={() => setDetailsOpen((open) => !open)}
      onRefresh={ide.refreshAll}
    />
  )
  const rightPanel = (narrowPanel: boolean, onClose: () => void) => (
    <GitGraphRightPanel
      selected={panelSelection}
      noMatches={filterActive && visibleRows.length === 0}
      actions={actions}
      actionsController={controller.actions}
      commitActionSupport={commitActionSupport}
      onParent={(id) => void history.reveal(id)}
      narrow={narrowPanel}
      onClose={onClose}
    />
  )
  return (
    <div
      ref={rootRef}
      className="relative flex h-full min-h-0 flex-col bg-background text-foreground"
    >
      <div className="flex min-h-0 flex-1">
        {narrow ? null : (
          <aside
            aria-label={t('gitGraph.branches', 'Branches')}
            className="flex w-[216px] min-w-[188px] max-w-[30%] shrink-0 flex-col border-r border-border bg-background"
          >
            <GitGraphBranchTree
              refs={refs.refs}
              currentRef={result?.currentRef}
              filter={history.filter}
              onChange={history.changeFilter}
              loading={refs.loading}
              error={refs.error}
              capable={refs.capable}
              {...ide.treeProps}
              className="h-full"
            />
          </aside>
        )}
        <section
          className="flex min-h-0 min-w-0 flex-1 flex-col"
          aria-label={t('gitGraph.commits', 'Commits')}
        >
          {toolbar}
          {history.error ? (
            <div
              role="alert"
              className="shrink-0 border-b border-border px-3 py-2 text-xs text-destructive [overflow-wrap:anywhere]"
            >
              {history.error}
            </div>
          ) : null}
          <div className="relative flex min-h-0 flex-1 flex-col">
            <div ref={graphHeader} className="hidden" aria-hidden="true" />
            <div
              ref={scrollRef}
              className="min-h-0 min-w-0 flex-1 overflow-auto scrollbar-sleek"
              aria-busy={loading}
              data-testid="git-graph-rows"
              onScroll={onScroll}
              role="listbox"
              aria-label={t('gitGraph.commits', 'Commits')}
            >
              <div className="relative w-full" style={{ height: virtualHeight }}>
                {virtualRows.map((virtualRow) => {
                  const viewModel = visibleRows[virtualRow.index]!
                  const item = viewModel.historyItem
                  return (
                    <GitGraphRow
                      key={item.id}
                      viewModel={viewModel}
                      virtualStart={virtualRow.start}
                      columns={columns}
                      draftGraphWidth={draftGraphWidth}
                      isSelected={selected?.id === item.id}
                      intlLocale={intlLocale}
                      currentRefId={result?.currentRef?.id}
                      workspaces={workspaces}
                      commitActionSupport={commitActionSupport}
                      actionsController={controller.actions}
                      onSelect={controller.select}
                      onSwitchToWorkspace={controller.switchToWorkspace}
                      onOpenCommitDiff={actions.openHistoryCommitDiff}
                      onHandleCommitAction={actions.handleCommitAction}
                      compact={narrow}
                    />
                  )
                })}
              </div>
              {loading && !result ? (
                <div className="flex items-center justify-center gap-2 p-6 text-xs text-muted-foreground">
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                  <span>{t('gitGraph.loadingCommits', 'Loading commits…')}</span>
                </div>
              ) : null}
              {result && visibleRows.length === 0 ? (
                filterActive ? (
                  <div
                    className="flex flex-col items-start gap-2 p-4 text-xs text-muted-foreground"
                    data-testid="git-graph-no-matches"
                  >
                    <span>{t('gitGraph.noMatchingCommits', 'No commits match these filters')}</span>
                    <Button variant="outline" size="xs" onClick={clearAllFilters}>
                      <RotateCcw className="size-3.5" aria-hidden="true" />
                      {t('gitGraph.clearFilters', 'Clear filters')}
                    </Button>
                  </div>
                ) : (
                  <div className="p-4 text-xs text-muted-foreground">
                    {t('gitGraph.noCommits', 'No commits yet')}
                  </div>
                )
              ) : null}
              {result?.hasMore ? (
                <div className="flex justify-center p-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={loading}
                    onClick={() => void history.loadMore()}
                  >
                    {t('gitGraph.loadMore', 'Load more')}
                  </Button>
                </div>
              ) : null}
            </div>
            <div
              role="separator"
              tabIndex={0}
              aria-orientation="vertical"
              aria-label={t('gitGraph.resizeColumn', 'Resize graph column')}
              aria-valuemin={minGraphWidth}
              aria-valuemax={maxGraphWidthClamped}
              aria-valuenow={draftGraphWidth}
              className="absolute inset-y-0 z-20 w-2 -translate-x-1/2 cursor-col-resize outline-none hover:bg-accent/60 focus-visible:bg-ring/40 focus-visible:ring-1 focus-visible:ring-ring"
              style={{ left: draftGraphWidth }}
              onMouseDown={onResizeStart}
              onDoubleClick={() => commitGraphWidth(76)}
              onKeyDown={(event) => {
                if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
                  event.preventDefault()
                  commitGraphWidth(
                    Math.max(
                      minGraphWidth,
                      Math.min(
                        maxGraphWidthClamped,
                        graphWidth + (event.key === 'ArrowLeft' ? -11 : 11)
                      )
                    )
                  )
                } else if (event.key === 'Home') {
                  event.preventDefault()
                  commitGraphWidth(76)
                } else if (event.key === 'End') {
                  event.preventDefault()
                  commitGraphWidth(maxGraphWidthClamped)
                }
              }}
            />
            {narrow && detailsOpen ? (
              <aside
                aria-label={t('gitGraph.commitDetails', 'Commit files and details')}
                data-testid="git-graph-details-panel"
                className="absolute inset-y-0 right-0 z-30 flex w-[min(370px,92%)] flex-col border-l border-border bg-background shadow-xs"
              >
                {rightPanel(true, () => setDetailsOpen(false))}
              </aside>
            ) : null}
          </div>
        </section>
        {narrow ? null : (
          <aside
            aria-label={t('gitGraph.commitDetails', 'Commit files and details')}
            className="flex w-[330px] min-w-[260px] max-w-[42%] shrink-0 flex-col border-l border-border bg-background"
          >
            {rightPanel(false, () => {})}
          </aside>
        )}
      </div>
    </div>
  )
}
