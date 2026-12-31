import {
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator
} from '@/components/ui/context-menu'
import { useTranslate } from '@/i18n/use-translate'
import type { GitHistoryItemRef } from '../../../../../shared/git/history/git-history-types'
import type { GitGraphRefAction } from './git-graph-branch-tree'

export function GitGraphBranchMenu({
  refItem,
  currentBranchName,
  onBranchAction
}: {
  refItem: GitHistoryItemRef
  currentBranchName?: string | null
  onBranchAction: (action: GitGraphRefAction, ref: GitHistoryItemRef) => void
}) {
  const t = useTranslate()
  const isTag = refItem.id.startsWith('refs/tags/')
  const isLocal = refItem.id.startsWith('refs/heads/')
  const isRemote = refItem.id.startsWith('refs/remotes/')
  const isCurrent = isLocal && currentBranchName === refItem.name
  return (
    <ContextMenuContent onClick={(event) => event.stopPropagation()}>
      <ContextMenuItem onSelect={() => onBranchAction('copy', refItem)}>
        {t('gitGraph.copyFullName', 'Copy full name')}
      </ContextMenuItem>
      {isLocal ? (
        <>
          <ContextMenuItem
            disabled={isCurrent}
            onSelect={() => onBranchAction('checkout', refItem)}
          >
            {t('gitGraph.checkoutBranch', 'Check out branch')}
          </ContextMenuItem>
          <ContextMenuItem onSelect={() => onBranchAction('push', refItem)}>
            {t('gitGraph.pushBranch', 'Push branch…')}
          </ContextMenuItem>
          <ContextMenuItem disabled={isCurrent} onSelect={() => onBranchAction('compare', refItem)}>
            {t('gitGraph.compareWithCurrent', 'Compare with current')}
          </ContextMenuItem>
          <ContextMenuItem disabled={isCurrent} onSelect={() => onBranchAction('merge', refItem)}>
            {t('gitGraph.mergeIntoCurrent', 'Merge into current')}
          </ContextMenuItem>
          <ContextMenuItem disabled={isCurrent} onSelect={() => onBranchAction('rebase', refItem)}>
            {t('gitGraph.rebaseCurrentOnto', 'Rebase current onto this')}
          </ContextMenuItem>
          <ContextMenuItem onSelect={() => onBranchAction('create-branch', refItem)}>
            {t('gitGraph.createBranchFrom', 'New branch from here…')}
          </ContextMenuItem>
          <ContextMenuItem
            disabled
            title={t(
              'gitIde.graph.worktreeUnavailable',
              'Create a worktree from the workspace menu for this branch.'
            )}
            onSelect={() => onBranchAction('create-worktree', refItem)}
          >
            {t('gitGraph.createWorktreeFrom', 'New worktree from here…')}
          </ContextMenuItem>
          <ContextMenuItem onSelect={() => onBranchAction('rename', refItem)}>
            {t('gitGraph.renameBranch', 'Rename branch…')}
          </ContextMenuItem>
          <ContextMenuSeparator />
          <ContextMenuItem
            disabled={isCurrent}
            className="text-destructive"
            onSelect={() => onBranchAction('delete-local', refItem)}
          >
            {t('gitGraph.deleteLocalBranch', 'Delete local branch…')}
          </ContextMenuItem>
        </>
      ) : isRemote ? (
        <>
          <ContextMenuItem onSelect={() => onBranchAction('checkout-track', refItem)}>
            {t('gitGraph.checkoutTracking', 'Check out and track')}
          </ContextMenuItem>
          <ContextMenuItem onSelect={() => onBranchAction('create-branch', refItem)}>
            {t('gitGraph.createBranchFrom', 'New branch from here…')}
          </ContextMenuItem>
          <ContextMenuItem
            disabled
            title={t(
              'gitIde.graph.worktreeUnavailable',
              'Create a worktree from the workspace menu for this branch.'
            )}
            onSelect={() => onBranchAction('create-worktree', refItem)}
          >
            {t('gitGraph.createWorktreeFrom', 'New worktree from here…')}
          </ContextMenuItem>
          <ContextMenuItem onSelect={() => onBranchAction('compare', refItem)}>
            {t('gitGraph.compareWithCurrent', 'Compare with current')}
          </ContextMenuItem>
          <ContextMenuItem onSelect={() => onBranchAction('merge', refItem)}>
            {t('gitGraph.mergeIntoCurrent', 'Merge into current')}
          </ContextMenuItem>
          <ContextMenuItem onSelect={() => onBranchAction('rebase', refItem)}>
            {t('gitGraph.rebaseCurrentOnto', 'Rebase current onto this')}
          </ContextMenuItem>
          <ContextMenuItem onSelect={() => onBranchAction('pull', refItem)}>
            {t('gitGraph.pullFrom', 'Pull from…')}
          </ContextMenuItem>
          <ContextMenuSeparator />
          <ContextMenuItem
            className="text-destructive"
            onSelect={() => onBranchAction('delete-remote', refItem)}
          >
            {t('gitGraph.deleteRemoteBranch', 'Delete remote branch…')}
          </ContextMenuItem>
        </>
      ) : isTag ? (
        <>
          <ContextMenuItem onSelect={() => onBranchAction('create-branch', refItem)}>
            {t('gitGraph.createBranchFrom', 'New branch from here…')}
          </ContextMenuItem>
          <ContextMenuItem onSelect={() => onBranchAction('push-tag', refItem)}>
            {t('gitGraph.pushTag', 'Push tag…')}
          </ContextMenuItem>
          <ContextMenuItem onSelect={() => onBranchAction('compare', refItem)}>
            {t('gitGraph.compareWithCurrent', 'Compare with current')}
          </ContextMenuItem>
        </>
      ) : null}
    </ContextMenuContent>
  )
}
