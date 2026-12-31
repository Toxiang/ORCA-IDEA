import {
  createElement,
  Fragment,
  useEffect,
  useMemo,
  useState,
  type JSX,
  type ReactNode
} from 'react'
import { ChevronDown, ChevronRight, FileDiff, Loader2 } from 'lucide-react'
import { FileTypeIcon, FolderIcon } from '@/components/icons/FileTypeIcon'
import { STATUS_COLORS } from '@/lib/source-control/paths/git-path-decoration'
import { STATUS_LABELS } from '../../../../../shared/git/status/git-status-labels'
import {
  toPermanentSourceControlRowOpenEvent,
  toSourceControlRowOpenEvent,
  type SourceControlRowOpenEvent
} from '@/components/right-sidebar/source-control/listing/split-open'
import { readGitCommandFailureMessage } from '@/components/right-sidebar/source-control/commit/git-command-failure-message'
import type { GitHistoryCommitFilesState } from '@/components/right-sidebar/source-control/sync/git-history-commit-files'
import type { GitBranchChangeEntry } from '../../../../../shared/git/diff/git-diff-compare-types'
import type { GitHistoryItem } from '../../../../../shared/git/history/git-history-types'
import type { useGitHistoryCommitActions } from '@/components/right-sidebar/source-control/sync/use-git-history-commit-actions'
import type { GitFileStatus } from '../../../../../shared/git/status/git-status-types'
import { summarizeChangeScopeEntries } from '@/components/right-sidebar/source-control/panel/change-scope'
import { useTranslate } from '@/i18n/use-translate'
import { buildGitGraphFileTree, type GitGraphFileTreeNode } from './git-graph-files-model'

function CommitFileRow({
  node,
  depth,
  onOpenFile
}: {
  node: Extract<GitGraphFileTreeNode, { kind: 'file' }>
  depth: number
  onOpenFile: (entry: GitBranchChangeEntry, event: SourceControlRowOpenEvent) => void
}): JSX.Element {
  const entry = node.entry
  const status = entry.status as GitFileStatus
  return (
    <button
      type="button"
      title={entry.path}
      data-testid="git-history-commit-file"
      className="group flex h-6 w-full min-w-0 items-center gap-1.5 pr-2 text-left text-xs outline-none transition-colors hover:bg-accent focus-visible:bg-accent focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
      style={{ paddingLeft: 8 + depth * 12 }}
      onClick={(event) => onOpenFile(entry, toSourceControlRowOpenEvent(event))}
      onDoubleClick={(event) => onOpenFile(entry, toPermanentSourceControlRowOpenEvent(event))}
    >
      {createElement(FileTypeIcon, {
        filePath: entry.path,
        className: 'size-3.5 shrink-0',
        style: { color: STATUS_COLORS[status] }
      })}
      <span className="min-w-0 flex-1 truncate text-foreground">{node.name}</span>
      {entry.added !== undefined ? (
        <span className="shrink-0 font-mono text-2xs text-[color:var(--git-decoration-added)]">
          +{entry.added}
        </span>
      ) : null}
      {entry.removed !== undefined ? (
        <span className="shrink-0 font-mono text-2xs text-[color:var(--git-decoration-deleted)]">
          −{entry.removed}
        </span>
      ) : null}
      <span
        className="w-3.5 shrink-0 text-center text-2xs font-bold"
        style={{ color: STATUS_COLORS[status] }}
        aria-label={STATUS_LABELS[status]}
      >
        {STATUS_LABELS[status]}
      </span>
    </button>
  )
}

export function GitGraphFilesPanel({
  item,
  actions
}: {
  item: GitHistoryItem
  actions: ReturnType<typeof useGitHistoryCommitActions>
}): JSX.Element {
  const t = useTranslate()
  const [files, setFiles] = useState<GitHistoryCommitFilesState>({ status: 'loading' })
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set())
  const loadFiles = actions.loadCommitFiles
  useEffect(() => {
    let live = true
    setFiles({ status: 'loading' })
    setCollapsed(new Set())
    void loadFiles(item)
      .then((entries) => {
        if (live) {
          setFiles({ status: 'ready', entries })
        }
      })
      .catch((cause) => {
        if (live) {
          setFiles({
            status: 'error',
            error: readGitCommandFailureMessage(cause) ?? String(cause)
          })
        }
      })
    return () => {
      live = false
    }
  }, [item, loadFiles])
  const tree = useMemo(
    () => (files.status === 'ready' ? buildGitGraphFileTree(files.entries) : []),
    [files]
  )
  const summary = files.status === 'ready' ? summarizeChangeScopeEntries(files.entries) : null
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
  const renderNodes = (nodes: readonly GitGraphFileTreeNode[], depth: number): ReactNode =>
    nodes.map((node) => {
      if (node.kind === 'file') {
        return (
          <CommitFileRow
            key={node.id}
            node={node}
            depth={depth}
            onOpenFile={(entry, event) => actions.openCommitFile(item, entry, event)}
          />
        )
      }
      const open = !collapsed.has(node.id)
      return (
        <Fragment key={node.id}>
          <button
            type="button"
            aria-expanded={open}
            title={node.id}
            onClick={() => toggle(node.id)}
            className="flex h-6 w-full min-w-0 items-center gap-1 pr-2 text-left text-xs text-foreground outline-none transition-colors hover:bg-accent focus-visible:bg-accent focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
            style={{ paddingLeft: 6 + depth * 12 }}
          >
            {open ? (
              <ChevronDown className="size-3 shrink-0 text-muted-foreground" aria-hidden="true" />
            ) : (
              <ChevronRight className="size-3 shrink-0 text-muted-foreground" aria-hidden="true" />
            )}
            <FolderIcon folderPath={node.name} open={open} className="size-3.5 shrink-0" />
            <span className="min-w-0 flex-1 truncate">{node.name}</span>
            <span className="shrink-0 text-2xs font-normal text-muted-foreground">
              {node.fileCount}
            </span>
          </button>
          {open && renderNodes(node.children, depth + 1)}
        </Fragment>
      )
    })
  const fileCount = summary?.files ?? 0
  return (
    <div className="flex min-h-0 flex-1 flex-col" data-testid="git-graph-files-panel">
      <div className="flex h-8 shrink-0 items-center gap-2 border-b border-border px-3 text-xs">
        <FileDiff className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
        <span className="font-medium">{t('gitGraph.changes', 'Changes')}</span>
        {files.status === 'ready' ? (
          <>
            <span className="min-w-0 truncate text-muted-foreground">
              {t('gitGraph.fileCount', '{{count}} files', {
                count: fileCount,
                defaultValue_one: '{{count}} file'
              })}
            </span>
            {summary?.lines ? (
              <span className="ml-auto flex shrink-0 items-center gap-1.5 font-mono text-2xs">
                <span className="text-[color:var(--git-decoration-added)]">
                  +{summary.lines.added}
                </span>
                <span className="text-[color:var(--git-decoration-deleted)]">
                  −{summary.lines.removed}
                </span>
              </span>
            ) : null}
          </>
        ) : null}
      </div>
      <div
        className="min-h-0 flex-1 overflow-auto scrollbar-sleek"
        aria-busy={files.status === 'loading'}
      >
        {files.status === 'loading' ? (
          <div className="flex items-center gap-2 px-3 py-2 text-xs text-muted-foreground">
            <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
            <span>{t('gitGraph.loadingFiles', 'Loading changed files…')}</span>
          </div>
        ) : null}
        {files.status === 'error' ? (
          <p className="wrap-anywhere px-3 py-2 text-xs text-destructive">{files.error}</p>
        ) : null}
        {files.status === 'ready' && files.entries.length === 0 ? (
          <p className="px-3 py-2 text-xs text-muted-foreground">
            {t(
              'auto.components.right.sidebar.GitHistoryCommitFiles.b2c3d4e5f6',
              'No file changes in this commit'
            )}
          </p>
        ) : null}
        {files.status === 'ready' && tree.length > 0 ? (
          <div className="py-1">{renderNodes(tree, 0)}</div>
        ) : null}
      </div>
    </div>
  )
}
