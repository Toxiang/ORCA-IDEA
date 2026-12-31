import { Fragment, useMemo, useState, type MouseEvent, type ReactNode } from 'react'
import {
  ChevronDown,
  ChevronRight,
  Folder,
  FolderOpen,
  GitBranch,
  List,
  Loader2,
  Search,
  Settings2,
  Tag,
  X
} from 'lucide-react'
import { Input } from '@/components/ui/input'
import {
  LocalBranches,
  RemoteBranches,
  GitRemote,
  CheckedOutBranch
} from '@/assets/idea-actions/git'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import type {
  GitHistoryItemRef,
  GitHistoryRefs
} from '../../../../../shared/git/history/git-history-types'
import {
  buildGitGraphBranchTree,
  countGitGraphBranchNodes,
  type GitGraphBranchNode
} from './git-graph-branch-tree-model'
import { GitGraphIconButton } from './git-graph-icon-button'
import { GitGraphBranchMenu } from './git-graph-branch-menu'
import { GitGraphRemoteMenu } from './git-graph-remote-menu'
import { ContextMenu, ContextMenuTrigger } from '@/components/ui/context-menu'

export type GitGraphRefAction =
  | 'copy'
  | 'checkout'
  | 'checkout-track'
  | 'create-branch'
  | 'create-worktree'
  | 'compare'
  | 'merge'
  | 'rebase'
  | 'pull'
  | 'delete-remote'
  | 'delete-local'
  | 'rename'
  | 'push'
  | 'push-tag'

export type GitGraphBranchTreeProps = {
  refs: GitHistoryItemRef[]
  currentRef?: GitHistoryItemRef
  filter: GitHistoryRefs
  onChange: (next: GitHistoryRefs) => void
  loading?: boolean
  error?: string
  capable?: boolean | null
  onPicked?: () => void
  className?: string
  remotes?: readonly { name: string; url: string }[]
  currentBranchName?: string | null
  onManageRemotes?: () => void
  onRemoteAction?: (action: 'fetch' | 'edit' | 'remove', remote: string) => void
  onBranchAction?: (action: GitGraphRefAction, ref: GitHistoryItemRef) => void
}

export function GitGraphBranchTree({
  refs,
  currentRef,
  filter,
  onChange,
  loading = false,
  error,
  capable,
  onPicked,
  className,
  remotes,
  currentBranchName,
  onManageRemotes,
  onRemoteAction,
  onBranchAction
}: GitGraphBranchTreeProps) {
  const t = useTranslate()
  const [query, setQuery] = useState('')
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set(['tags']))
  const search = query.trim()
  const tree = useMemo(
    () => buildGitGraphBranchTree(refs, query, currentRef?.id, remotes),
    [refs, query, currentRef?.id, remotes]
  )
  const selectedSet = useMemo(
    () =>
      Array.isArray(filter)
        ? new Set(filter)
        : filter === 'head' && currentRef
          ? new Set([currentRef.id])
          : new Set<string>(),
    [filter, currentRef]
  )
  const isSelected = (refId: string): boolean => (filter === 'all' ? false : selectedSet.has(refId))
  const isCollapsed = (id: string): boolean => !search && collapsed.has(id)
  const toggle = (id: string): void => {
    setCollapsed((previous) => {
      const next = new Set(previous)
      if (next.has(id)) {
        next.delete(id)
      } else {
        next.add(id)
      }
      return next
    })
  }
  const selectRef = (refId: string, event: MouseEvent): void => {
    if (event.metaKey || event.ctrlKey) {
      const base = Array.isArray(filter)
        ? filter
        : filter === 'head' && currentRef
          ? [currentRef.id]
          : []
      const next = base.includes(refId) ? base.filter((id) => id !== refId) : [...base, refId]
      onChange(next.length ? [...next].sort() : 'all')
    } else {
      onChange([refId])
    }
    onPicked?.()
  }
  const branchRow = (node: Extract<GitGraphBranchNode, { kind: 'branch' }>, depth: number) => {
    const selected = isSelected(node.id)
    const isTag = node.id.startsWith('refs/tags/')
    const checkedOut = currentBranchName
      ? node.id === `refs/heads/${currentBranchName}`
      : node.id.startsWith('refs/heads/') && node.id === currentRef?.id
    const Icon = isTag ? Tag : checkedOut ? CheckedOutBranch : GitBranch
    return (
      <ContextMenu key={node.id}>
        <ContextMenuTrigger asChild>
          <button
            type="button"
            data-git-branch={node.id}
            data-current={selected}
            aria-current={selected ? 'true' : undefined}
            title={node.ref.name}
            onClick={(event) => selectRef(node.id, event)}
            className={cn(
              'flex h-6 w-full min-w-0 items-center gap-1.5 pr-2 text-left text-xs text-foreground outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
              selected && 'bg-accent font-medium'
            )}
            style={{ paddingLeft: 8 + depth * 12 }}
          >
            <Icon
              className={cn(
                'size-3.5 shrink-0',
                selected ? 'text-foreground' : 'text-muted-foreground'
              )}
              aria-hidden="true"
            />
            <span className="min-w-0 truncate">{node.label}</span>
          </button>
        </ContextMenuTrigger>
        {onBranchAction ? (
          <GitGraphBranchMenu
            refItem={node.ref}
            currentBranchName={currentBranchName}
            onBranchAction={onBranchAction}
          />
        ) : null}
      </ContextMenu>
    )
  }
  const renderNodes = (nodes: readonly GitGraphBranchNode[], depth: number): ReactNode =>
    nodes.map((node) => {
      if (node.kind === 'branch') {
        return branchRow(node, depth)
      }
      const open = !isCollapsed(node.id)
      return (
        <Fragment key={node.id}>
          <button
            type="button"
            aria-expanded={open}
            onClick={() => toggle(node.id)}
            className="flex h-6 w-full min-w-0 items-center gap-1 pr-2 text-left text-xs text-muted-foreground outline-none transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
            style={{ paddingLeft: 6 + depth * 12 }}
          >
            {open ? (
              <ChevronDown className="size-3 shrink-0" aria-hidden="true" />
            ) : (
              <ChevronRight className="size-3 shrink-0" aria-hidden="true" />
            )}
            {open ? (
              <FolderOpen className="size-3.5 shrink-0" aria-hidden="true" />
            ) : (
              <Folder className="size-3.5 shrink-0" aria-hidden="true" />
            )}
            <span className="min-w-0 truncate">{node.label}</span>
          </button>
          {open && renderNodes(node.children, depth + 1)}
        </Fragment>
      )
    })
  const sectionOpen = (id: string): boolean => !isCollapsed(id)
  const sectionHeader = (id: string, label: string, count: number, icon: ReactNode) => (
    <button
      type="button"
      aria-expanded={sectionOpen(id)}
      onClick={() => toggle(id)}
      className="flex h-6 w-full items-center gap-1 px-1 text-left text-2xs font-semibold text-muted-foreground outline-none transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
    >
      {sectionOpen(id) ? (
        <ChevronDown className="size-3 shrink-0" aria-hidden="true" />
      ) : (
        <ChevronRight className="size-3 shrink-0" aria-hidden="true" />
      )}
      {icon}
      <span className="min-w-0 flex-1 truncate">{label}</span>
      <span className="pr-1 tabular-nums text-2xs font-normal text-muted-foreground">{count}</span>
    </button>
  )
  const noMatches =
    !loading &&
    !error &&
    refs.length > 0 &&
    tree.local.length === 0 &&
    tree.remotes.length === 0 &&
    tree.tags.length === 0
  return (
    <div
      className={cn('flex h-full min-h-0 flex-col bg-background', className)}
      data-testid="git-graph-branch-tree"
    >
      <div className="relative shrink-0 p-2">
        <Search
          className="pointer-events-none absolute left-4 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <Input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t('gitGraph.searchBranches', 'Search branches')}
          aria-label={t('gitGraph.searchBranches', 'Search branches')}
          className="h-7 pr-7 pl-7 text-xs"
        />
        {onManageRemotes ? (
          <GitGraphIconButton
            icon={Settings2}
            label={t('gitIde.remotes.title', 'Manage remotes')}
            className="absolute right-8 top-1/2 -translate-y-1/2"
            onClick={onManageRemotes}
          />
        ) : null}
        {query ? (
          <GitGraphIconButton
            icon={X}
            label={t('gitGraph.clearBranchSearch', 'Clear branch search')}
            className="absolute right-2.5 top-1/2 -translate-y-1/2"
            onClick={() => setQuery('')}
          />
        ) : null}
      </div>
      <div className="min-h-0 flex-1 overflow-auto scrollbar-sleek" aria-busy={loading}>
        {currentRef ? (
          <button
            type="button"
            data-current={selectedSet.has(currentRef.id)}
            aria-current={selectedSet.has(currentRef.id) ? 'true' : undefined}
            onClick={(event) => selectRef(currentRef.id, event)}
            className={cn(
              'flex h-6 w-full min-w-0 items-center gap-1 px-2 text-left text-2xs text-muted-foreground outline-none transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
              selectedSet.has(currentRef.id) && 'bg-accent text-foreground'
            )}
          >
            <span className="shrink-0">
              {t('gitGraph.headCurrentBranch', 'HEAD (Current branch)')}
            </span>
            <span className="min-w-0 truncate font-medium text-foreground">{currentRef.name}</span>
          </button>
        ) : null}
        <button
          type="button"
          data-current={filter === 'all'}
          aria-current={filter === 'all' ? 'true' : undefined}
          onClick={() => {
            onChange('all')
            onPicked?.()
          }}
          className={cn(
            'flex h-6 w-full items-center gap-1.5 px-2 text-left text-xs outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
            filter === 'all' && 'bg-accent font-medium'
          )}
        >
          <List className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
          <span className="truncate">{t('gitGraph.allBranches', 'All branches')}</span>
        </button>
        {loading ? (
          <div className="flex items-center gap-2 px-2 py-2 text-xs text-muted-foreground">
            <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
            <span>{t('gitGraph.loadingBranches', 'Loading branches...')}</span>
          </div>
        ) : null}
        {error ? <p className="wrap-anywhere px-2 py-2 text-xs text-destructive">{error}</p> : null}
        {capable === false ? (
          <p className="px-2 py-2 text-xs text-muted-foreground">
            {t('gitGraph.oldServer', "This server's Orca version shows only the current branch")}
          </p>
        ) : null}
        {!loading && !error && capable !== false ? (
          <>
            <div className="mt-1 border-t border-border/60 pt-1">
              {sectionHeader(
                'local',
                t('gitGraph.localBranches', 'Local'),
                countGitGraphBranchNodes(tree.local),
                <LocalBranches className="size-4 shrink-0" aria-hidden="true" />
              )}
              {sectionOpen('local') && renderNodes(tree.local, 1)}
            </div>
            {tree.remotes.length > 0 ? (
              <div className="mt-1 border-t border-border/60 pt-1">
                {sectionHeader(
                  'remotes',
                  t('gitGraph.remoteBranches', 'Remote'),
                  tree.remotes.reduce(
                    (sum, remote) => sum + countGitGraphBranchNodes(remote.children),
                    0
                  ),
                  <RemoteBranches className="size-4 shrink-0" aria-hidden="true" />
                )}
                {sectionOpen('remotes')
                  ? tree.remotes.map((remote) => {
                      const open = !isCollapsed(remote.id)
                      return (
                        <Fragment key={remote.id}>
                          <ContextMenu key={`${remote.id}:menu`}>
                            <ContextMenuTrigger asChild>
                              <button
                                type="button"
                                aria-expanded={open}
                                title={remote.url ?? remote.label}
                                onClick={() => toggle(remote.id)}
                                className="flex h-6 w-full min-w-0 items-center gap-1 pr-2 text-left text-xs text-muted-foreground outline-none transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                                style={{ paddingLeft: 18 }}
                              >
                                {open ? (
                                  <ChevronDown className="size-3 shrink-0" aria-hidden="true" />
                                ) : (
                                  <ChevronRight className="size-3 shrink-0" aria-hidden="true" />
                                )}
                                <GitRemote className="size-3.5 shrink-0" aria-hidden="true" />
                                <span className="min-w-0 truncate">{remote.label}</span>
                              </button>
                            </ContextMenuTrigger>
                            {onRemoteAction ? (
                              <GitGraphRemoteMenu
                                remoteName={remote.label}
                                onRemoteAction={onRemoteAction}
                              />
                            ) : null}
                          </ContextMenu>
                          {open && renderNodes(remote.children, 2)}
                        </Fragment>
                      )
                    })
                  : null}
              </div>
            ) : null}
            {tree.tags.length > 0 ? (
              <div className="mt-1 border-t border-border/60 pt-1">
                {sectionHeader(
                  'tags',
                  t('gitGraph.tags', 'Tags'),
                  countGitGraphBranchNodes(tree.tags),
                  <Tag className="size-3.5 shrink-0" aria-hidden="true" />
                )}
                {sectionOpen('tags') && renderNodes(tree.tags, 1)}
              </div>
            ) : null}
          </>
        ) : null}
        {noMatches ? (
          <p className="px-2 py-2 text-xs text-muted-foreground">
            {t('gitGraph.noMatchingBranches', 'No branches match')}
          </p>
        ) : null}
        {!loading && !error && capable !== false && refs.length === 0 && !currentRef ? (
          <p className="px-2 py-2 text-xs text-muted-foreground">
            {t('gitGraph.noBranches', 'No local or remote branches')}
          </p>
        ) : null}
      </div>
    </div>
  )
}
