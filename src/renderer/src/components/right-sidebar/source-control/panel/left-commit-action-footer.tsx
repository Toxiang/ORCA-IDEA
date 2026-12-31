import { useState } from 'react'
import { History } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  WorkspaceGitDialog,
  localGitTools,
  gitToolNames
} from '@/components/sidebar/WorkspaceGitDialog'
import { useTranslate } from '@/i18n/use-translate'
import { useGitCommitActionsSupport } from '@/runtime/source-control/git/git-commit-actions-capability'
import { shouldRenderCommitArea } from '../commit/component-gates'
import { SourceControlCommitSurface } from './commit-surface'
import type { SourceControlPanelReadyProps } from './panel-props'

function LeftCommitScopeSummary({
  model
}: {
  model: SourceControlPanelReadyProps['model']
}): React.JSX.Element {
  const t = useTranslate()
  const staged = model.grouped.staged.length
  const [amend, setAmend] = useState(false)
  const local = localGitTools(model)
  return (
    <div data-left-commit-scope="" className="px-3 py-1.5">
      <div className="flex items-center justify-between gap-1">
        <span
          data-left-commit-count=""
          className="min-w-0 truncate text-xs tabular-nums text-muted-foreground"
        >
          {staged
            ? t('editorPreview.commit.stagedCount', '{{count}} 个已暂存', { count: staged })
            : t('components.workspaceGit.choose', 'Check files to stage')}
        </span>
        {local && (
          <Button
            size="xs-compact"
            variant="ghost-muted"
            disabled={
              model.isCommitting ||
              model.isExecutingBulk ||
              model.isRemoteOperationActive ||
              !model.activeGitStatusHead ||
              model.conflictOperation !== 'unknown'
            }
            onClick={() => setAmend(true)}
            data-amend=""
          >
            <History className="size-3" />
            {gitToolNames(t).amend}…
          </Button>
        )}
      </div>
      {amend && local && (
        <WorkspaceGitDialog model={model} tool="amend" onClose={() => setAmend(false)} />
      )}
      {model.hasPartiallyStagedChanges && (
        <p className="text-2xs text-status-warning-text">
          {t('editorPreview.commit.partial', '部分暂存：同一文件还有未暂存内容')}
        </p>
      )}
    </div>
  )
}

/** Left commit view: the staged scope stays visible above the existing commit composer/action. */
export function LeftCommitActionFooter(
  props: SourceControlPanelReadyProps
): React.JSX.Element | null {
  const { model } = props
  const recovery = useGitCommitActionsSupport(
    model.conflictOperation === 'revert' ? model.activeRepoTarget : null
  )
  const shown =
    model.changeScope.kind !== 'commit' &&
    shouldRenderCommitArea(
      model.unresolvedConflicts.length,
      model.conflictOperation,
      recovery.supported
    )
  if (!shown) {
    return null
  }
  return (
    <div
      data-left-commit-action=""
      className="max-h-[60%] shrink-0 overflow-y-auto border-t border-sidebar-border bg-sidebar"
    >
      <LeftCommitScopeSummary key={model.activeWorktreeId} model={model} />
      <SourceControlCommitSurface {...props} showGenericEmptyState={false} />
    </div>
  )
}
