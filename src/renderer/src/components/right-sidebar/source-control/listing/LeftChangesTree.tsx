import { useMemo } from 'react'
import { ChevronDown, ChevronRight, Folder, FolderOpen, Undo2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { FileTypeIcon } from '@/components/icons/FileTypeIcon'
import { useTranslate } from '@/i18n/use-translate'
import { STATUS_COLORS } from '@/lib/source-control/paths/git-path-decoration'
import { STATUS_LABELS } from '../../../../../../shared/git/status/git-status-labels'
import type { GitStatusEntry } from '../../../../../../shared/git/status/git-status-types'
import {
  buildSourceControlTree,
  compactSourceControlTree,
  flattenSourceControlTree,
  type SourceControlTreeNode
} from '../../../../../../shared/source-control/listing/source-control-tree'
import {
  getUnstageAllPaths,
  isStageableStatusEntry
} from '../../../../../../shared/source-control/listing/source-control-discard-all-sequence'
import { canDiscardStatusEntry } from '../../../../../../shared/source-control/listing/source-control-entry-actions'
import type { SourceControlPanelModel } from '../panel/use-panel-model'
import { DiffLineCounts } from './diff-line-counts'

export function canShowChangesTree(model: SourceControlPanelModel) {
  return (
    model.conflictOperation === 'unknown' &&
    !model.repositoryHuge &&
    model.entries.length <= 500 &&
    !model.entries.some((entry) => entry.submodule || entry.submoduleRoot || entry.conflictStatus)
  )
}
type Change = { path: string; staged?: GitStatusEntry; remaining?: GitStatusEntry }
function collect(nodes: SourceControlTreeNode<Change, string>[]): Change[] {
  return nodes.flatMap((node) => (node.type === 'file' ? [node.entry] : collect(node.children)))
}
export function LeftChangesTree({ model }: { model: SourceControlPanelModel }) {
  const t = useTranslate()
  const { displaySections, collapsedTreeDirs, toggleTreeDir } = model
  const changes = useMemo(() => {
    const files = new Map<string, Change>()
    for (const section of displaySections) {
      for (const entry of section.items) {
        const file: Change = files.get(entry.path) ?? { path: entry.path }
        if (entry.area === 'staged') {
          file.staged = entry
        } else {
          file.remaining = entry
        }
        files.set(entry.path, file)
      }
    }
    return [...files.values()]
  }, [displaySections])
  const tree = useMemo(
    () => compactSourceControlTree(buildSourceControlTree('changes', changes)),
    [changes]
  )
  const rows = useMemo(
    () => flattenSourceControlTree(tree, collapsedTreeDirs),
    [tree, collapsedTreeDirs]
  )
  const busy =
    model.isCommitting ||
    model.isExecutingBulk ||
    model.isRemoteOperationActive ||
    !model.activeRepoTarget
  const check = (files: Change[], name: string) => {
    const pending = files.flatMap((file) =>
      file.remaining && isStageableStatusEntry(file.remaining) ? [file.path] : []
    )
    const staged = getUnstageAllPaths(files.flatMap((file) => (file.staged ? [file.staged] : [])))
    const all = files.every((file) => file.staged && !file.remaining)
    const remove = all || !pending.length
    return (
      <Checkbox
        size="sm"
        aria-label={name}
        title={
          remove
            ? t('components.workspaceGit.unstage', 'Unstage')
            : t('components.workspaceGit.stage', 'Stage changes')
        }
        disabled={busy || !(remove ? staged : pending).length}
        checked={all ? true : staged.length ? 'indeterminate' : false}
        onCheckedChange={() =>
          void (remove ? model.handleUnstagePaths(staged) : model.handleStageAllPaths(pending))
        }
      />
    )
  }
  const directory = (key: string, label: string, files: Change[], root = false) => {
    const expanded = !collapsedTreeDirs.has(key)
    const Chevron = expanded ? ChevronDown : ChevronRight
    const Icon = expanded ? FolderOpen : Folder
    return (
      <>
        <Button
          variant="ghost-muted"
          size="icon-xs"
          aria-label={label}
          aria-expanded={expanded}
          onClick={() => toggleTreeDir(key)}
        >
          <Chevron className="size-3" />
        </Button>
        {check(files, label)}
        <Button
          variant="ghost-inset"
          size="inlineInherit"
          className="min-w-0 flex-1 justify-start"
          title={label}
          onClick={() => toggleTreeDir(key)}
        >
          {!root && <Icon className="size-3.5 shrink-0 text-muted-foreground" />}
          <span className={root ? 'truncate font-semibold' : 'truncate'}>{label}</span>
          <span className="text-2xs text-muted-foreground tabular-nums">{files.length}</span>
        </Button>
      </>
    )
  }
  return (
    <div data-left-changes-tree="" className="px-1 text-xs">
      <div className="flex h-7 items-center gap-1.5">
        {directory('changes', t('components.sourceControlGitMenu.changes', '更改'), changes, true)}
      </div>
      {!collapsedTreeDirs.has('changes') &&
        rows.map((row) => {
          const paddingInlineStart = (row.depth + 1) * 12
          if (row.type === 'directory') {
            return (
              <div
                key={row.key}
                style={{ paddingInlineStart }}
                className="flex h-7 items-center gap-1.5"
              >
                {directory(row.key, row.name, collect(row.children))}
              </div>
            )
          }
          const { remaining, staged } = row.entry
          const entry = remaining ?? staged!
          const color = STATUS_COLORS[entry.status]
          return (
            <div
              key={row.key}
              data-change-file={entry.path}
              style={{ paddingInlineStart: paddingInlineStart + 26 }}
              className="group flex h-7 items-center gap-1.5 rounded-md pe-1 hover:bg-sidebar-accent"
            >
              {check([row.entry], entry.path)}
              <Button
                variant="ghost-inset"
                size="inlineInherit"
                className="min-w-0 flex-1 justify-start"
                title={entry.path}
                onClick={(event) => model.handleOpenDiff(entry, event)}
              >
                <FileTypeIcon filePath={entry.path} className="size-3.5 shrink-0" />
                <span className="min-w-0 flex-1 truncate text-start">{row.name}</span>
                <DiffLineCounts added={entry.added} removed={entry.removed} />
                <span style={{ color }} className="text-2xs font-semibold">
                  {STATUS_LABELS[entry.status]}
                </span>
              </Button>
              {staged && remaining && (
                <Button
                  variant="ghost-muted"
                  size="xs-compact"
                  onClick={() => model.handleOpenDiff(staged)}
                >
                  {t('components.workspaceGit.index', 'Staged')}
                </Button>
              )}
              {canDiscardStatusEntry(entry) && (
                <Button
                  size="icon-xs"
                  variant="ghost-muted"
                  className="hidden group-hover:inline-flex group-focus-within:inline-flex"
                  disabled={busy}
                  title={t('components.workspaceGit.restore', 'Roll back…')}
                  aria-label={t('components.workspaceGit.restore', 'Roll back…')}
                  onClick={() => model.requestDiscardEntry(entry)}
                >
                  <Undo2 className="size-3" />
                </Button>
              )}
            </div>
          )
        })}
    </div>
  )
}
