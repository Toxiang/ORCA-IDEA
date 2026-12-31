import { useEffect, useState } from 'react'
import { GitCommitHorizontal, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { getRuntimeGitHistory } from '@/runtime/source-control/git/runtime-git-status-client'
import type { GitHistoryItem } from '../../../../../../shared/git/history/git-history-types'
import type { SourceControlPanelModel } from './use-panel-model'
import {
  SourceControlFilterRow,
  SourceControlFilterToggle,
  useSourceControlFilterToggleFocus,
  type SourceControlFileFilterProps
} from './file-filter-controls'
import { SourceControlBranchPicker } from '../branches/SourceControlBranchPicker'

export function LeftCommitToolbar({
  model,
  graph,
  filter
}: {
  model: SourceControlPanelModel
  graph: React.ReactNode
  filter: SourceControlFileFilterProps
}) {
  const t = useTranslate()
  const { toggleRef, onCollapsed } = useSourceControlFilterToggleFocus()
  const {
    activeRepoTarget: target,
    activeConnectionId,
    worktreePath,
    activeWorktreeId: worktreeId,
    activeGitStatusHead: head
  } = model
  const [latest, setLatest] = useState<GitHistoryItem>()
  useEffect(() => {
    if (!target || !worktreePath || !head) {
      return undefined
    }
    let stale = false
    void getRuntimeGitHistory(
      { target, worktreePath, worktreeId, connectionId: activeConnectionId ?? undefined },
      { refs: 'head', limit: 1 }
    )
      .then((page) => {
        if (!stale) {
          setLatest(page.items[0])
        }
      })
      .catch(() => {})
    return () => {
      stale = true
    }
  }, [target, worktreePath, worktreeId, activeConnectionId, head])
  const refresh = t('components.workspaceGit.refresh', 'Refresh changes')
  return (
    <div className="border-b border-sidebar-border px-2 py-1">
      <div className="flex h-7 min-w-0 items-center gap-1">
        {filter.filterExpanded ? (
          <SourceControlFilterRow {...filter} onCollapsed={onCollapsed} />
        ) : (
          <>
            <div className="flex min-w-0 flex-1 items-center">
              {model.branchName ? (
                <SourceControlBranchPicker model={model} showCopyBranch />
              ) : (
                <span className="truncate font-mono text-xs">HEAD</span>
              )}
            </div>
            {graph}
            <Button
              variant="ghost-muted"
              size="icon-xs"
              title={refresh}
              aria-label={refresh}
              onClick={() => void model.refreshActiveGitStatus()}
            >
              <RefreshCw className="size-3.5" />
            </Button>
            <SourceControlFilterToggle {...filter} ref={toggleRef} embedded={false} />
          </>
        )}
      </div>
      {latest && latest.id === head && (
        <Button
          variant="ghost-muted"
          size="xs-compact"
          className="w-full min-w-0 justify-start"
          data-latest-commit=""
          title={[latest.id, latest.author, latest.message].join('\n')}
          onClick={() => void model.openHistoryCommitDiff(latest)}
        >
          <GitCommitHorizontal className="size-3.5 shrink-0" />
          <span className="font-mono text-2xs">{latest.id.slice(0, 7)}</span>
          <span className="truncate">{latest.subject}</span>
        </Button>
      )}
    </div>
  )
}
