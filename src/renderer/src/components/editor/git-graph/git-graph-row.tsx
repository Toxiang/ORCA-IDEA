import { useLatchedOpen } from '@/app-shell/root-surfaces/use-latched-open'
import React, { useState } from 'react'
import { ContextMenu, ContextMenuTrigger } from '@/components/ui/context-menu'
import { GitHistoryCommitContextMenu } from '@/components/right-sidebar/source-control/sync/git-history-commit-context-menu'
import { GitHistoryGraphSvg } from '@/components/right-sidebar/source-control/sync/git-history-graph-svg'
import type { GitHistoryItem } from '../../../../../shared/git/history/git-history-types'
import { GitGraphCommitActionControls } from './git-graph-commit-action-controls'
import { GitGraphRefs } from './git-graph-ref-menu'
import { formatGitGraphCompactDate, gitGraphTimestampTooltip } from './git-graph-format'
import { cn } from '@/lib/class-names'

type GitGraphRowProps = {
  viewModel: React.ComponentProps<typeof GitHistoryGraphSvg>['viewModel']
  virtualStart: number
  columns: string
  draftGraphWidth: number
  isSelected: boolean
  intlLocale: string
  currentRefId?: string
  workspaces: React.ComponentProps<typeof GitGraphRefs>['workspaces']
  commitActionSupport: React.ComponentProps<typeof GitGraphRefs>['support']
  actionsController: React.ComponentProps<typeof GitGraphRefs>['controller']
  compact?: boolean
  onSelect: (id: string) => void
  onSwitchToWorkspace: React.ComponentProps<typeof GitGraphRefs>['onSwitch']
  onOpenCommitDiff: (item: GitHistoryItem) => Promise<void>
  onHandleCommitAction: React.ComponentProps<typeof GitHistoryCommitContextMenu>['onAction']
}

export const GitGraphRow = React.memo(function GitGraphRow({
  viewModel,
  virtualStart,
  columns,
  draftGraphWidth,
  isSelected,
  intlLocale,
  currentRefId,
  workspaces,
  commitActionSupport,
  actionsController,
  compact = false,
  onSelect,
  onSwitchToWorkspace,
  onOpenCommitDiff,
  onHandleCommitAction
}: GitGraphRowProps): React.JSX.Element {
  const [menuOpen, setMenuOpen] = useState(false)
  const hasOpenedMenu = useLatchedOpen(menuOpen)
  const item = viewModel.historyItem
  const dateText = formatGitGraphCompactDate(item.timestamp, intlLocale)
  const dateTitle = gitGraphTimestampTooltip(item.timestamp, intlLocale)

  return (
    <ContextMenu open={menuOpen} onOpenChange={setMenuOpen}>
      <ContextMenuTrigger asChild>
        <div
          role="option"
          aria-selected={isSelected}
          tabIndex={0}
          className={cn(
            'absolute left-0 top-0 grid h-6 w-full cursor-default items-center text-xs outline-none transition-colors hover:bg-accent focus-visible:bg-accent focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
            isSelected && 'bg-accent'
          )}
          style={{
            transform: `translateY(${virtualStart}px)`,
            gridTemplateColumns: columns
          }}
          data-current={isSelected}
          data-git-commit={item.id}
          data-parent-count={item.parentIds.length}
          onClick={() => onSelect(item.id)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault()
              onSelect(item.id)
            }
          }}
        >
          <div className="flex h-full min-w-0 items-center overflow-hidden pl-2">
            <GitHistoryGraphSvg viewModel={viewModel} visibleWidth={draftGraphWidth} />
          </div>
          <div className="flex min-w-0 items-center gap-2 overflow-hidden pr-2">
            <span
              className="min-w-0 shrink truncate text-left text-foreground"
              title={item.subject}
              onDoubleClick={(event) => {
                event.stopPropagation()
                void onOpenCommitDiff(item)
              }}
            >
              {item.subject}
            </span>
            {item.references && item.references.length > 0 ? (
              <span className="flex min-w-0 max-w-[55%] shrink-0 items-center overflow-hidden">
                <GitGraphRefs
                  controller={actionsController}
                  support={commitActionSupport}
                  onCheckout={(ref) => actionsController.requestBranch(item, ref)}
                  workspaces={workspaces}
                  references={item.references}
                  onSwitch={onSwitchToWorkspace}
                  currentRefId={currentRefId}
                  className="min-w-0 flex-nowrap overflow-hidden"
                />
              </span>
            ) : null}
          </div>
          {compact ? null : (
            <>
              <span className="truncate pr-2 text-muted-foreground" title={item.author}>
                {item.author}
              </span>
              <span
                className="truncate whitespace-nowrap pr-3 text-right text-2xs text-muted-foreground"
                title={dateTitle}
              >
                {dateText}
              </span>
            </>
          )}
        </div>
      </ContextMenuTrigger>
      {hasOpenedMenu ? (
        <GitHistoryCommitContextMenu item={item} onAction={onHandleCommitAction}>
          <GitGraphCommitActionControls
            item={item}
            controller={actionsController}
            support={commitActionSupport}
            menu
          />
        </GitHistoryCommitContextMenu>
      ) : null}
    </ContextMenu>
  )
})
