import { FileDiff, X } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import type { useGitHistoryCommitActions } from '@/components/right-sidebar/source-control/sync/use-git-history-commit-actions'
import type { useGitCommitActionsSupport } from '@/runtime/source-control/git/git-commit-actions-capability'
import type { GitHistoryItem } from '../../../../../shared/git/history/git-history-types'
import type { GitGraphCommitActionsController } from './git-graph-commit-actions-controller'
import {
  GitGraphCommitActionControls,
  GitGraphCommitConfirmStrip
} from './git-graph-commit-action-controls'
import { GitGraphDetails } from './git-graph-details'
import { GitGraphFilesPanel } from './git-graph-files-tree'
import { GitGraphIconButton } from './git-graph-icon-button'

export function GitGraphRightPanel({
  selected,
  actions,
  actionsController,
  commitActionSupport,
  onParent,
  narrow,
  onClose,
  noMatches
}: {
  selected?: GitHistoryItem
  actions: ReturnType<typeof useGitHistoryCommitActions>
  actionsController: GitGraphCommitActionsController
  commitActionSupport: ReturnType<typeof useGitCommitActionsSupport>
  onParent: (id: string) => void
  narrow: boolean
  onClose: () => void
  noMatches?: boolean
}) {
  const t = useTranslate()
  return (
    <>
      {narrow ? (
        <div className="flex h-8 shrink-0 items-center justify-between border-b border-border px-3 text-xs font-medium">
          <span>{t('gitGraph.commitDetailsTitle', 'Commit details')}</span>
          <GitGraphIconButton
            icon={X}
            label={t('gitGraph.hideDetails', 'Hide commit details')}
            onClick={onClose}
          />
        </div>
      ) : null}
      {selected ? (
        <>
          <GitGraphCommitConfirmStrip controller={actionsController} />
          <GitGraphFilesPanel key={`files:${selected.id}`} item={selected} actions={actions} />
          <div
            className="max-h-[46%] min-h-0 shrink-0 overflow-auto border-t border-border scrollbar-sleek"
            data-testid="git-graph-details"
          >
            <GitGraphDetails
              key={selected.id}
              item={selected}
              commitActions={
                <GitGraphCommitActionControls
                  item={selected}
                  controller={actionsController}
                  support={commitActionSupport}
                  leading={
                    <GitGraphIconButton
                      icon={FileDiff}
                      label={t('gitGraph.openDiff', 'Open diff')}
                      variant="outline"
                      size="icon-xs"
                      onClick={() => void actions.openHistoryCommitDiff(selected)}
                    />
                  }
                />
              }
              actions={actions}
              onParent={onParent}
            />
          </div>
        </>
      ) : (
        <div className="p-3 text-xs text-muted-foreground" data-testid="git-graph-right-empty">
          {noMatches
            ? t('gitGraph.noMatchingCommits', 'No commits match these filters')
            : t('gitGraph.selectCommit', 'Select a commit to view files and details')}
        </div>
      )}
    </>
  )
}
