import { useEffect, useState, useRef } from 'react'
import { isWebClientLocation } from '@/app-shell/platform/web-client-location'
import { appStoreActions } from '@/store/actions'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogHeader,
  DialogFooter
} from '@/components/ui/dialog'
import { useTranslate, type Translate } from '@/i18n/use-translate'
import { readIpcErrorDetail } from '@/runtime/errors/ipc-error'
import type { SourceControlPanelModel } from '@/components/right-sidebar/source-control/panel/use-panel-model'
import type {
  WorkspaceGitTool,
  WorkspaceGitResult
} from '../../../../shared/git/commands/workspace-git-tool'
import { getRepoExecutionHostId } from '../../../../shared/execution-host/execution-host'
import { useAppStateValue } from '@/store/retained-views/app-state-view'
import { selectWorktreeAgentActivitySummary } from './workspace-card/activity/worktree-agent-activity-summary'

export function localGitTools(model: SourceControlPanelModel) {
  return (
    !isWebClientLocation() &&
    model.activeRepo &&
    model.activeRepoTarget?.kind === 'local' &&
    !model.activeConnectionId &&
    (!model.activeWorktree?.hostId || model.activeWorktree.hostId === 'local') &&
    getRepoExecutionHostId(model.activeRepo) === 'local' &&
    !model.activeWorktree?.taskFolderRoot &&
    !model.isFolder
  )
}
export function gitToolNames(t: Translate) {
  return {
    reset: t('components.workspaceGit.reset', 'Reset HEAD (soft)'),
    tag: t('components.workspaceGit.tag', 'New tag'),
    checkout: t('components.workspaceGit.checkout', 'Checkout tag or revision'),
    merge: t('components.workspaceGit.merge', 'Merge (fast-forward only)'),
    stash: t('components.workspaceGit.stash', 'Stash changes'),
    unstash: t('components.workspaceGit.unstash', 'Apply stash'),
    patch: t('components.workspaceGit.patch', 'View and copy patch'),
    remotes: t('components.workspaceGit.remotes', 'Manage remotes'),
    amend: t('components.workspaceGit.amend', 'Amend last commit')
  }
}
export function WorkspaceGitDialog({
  model,
  tool,
  onClose
}: {
  model: SourceControlPanelModel
  tool: WorkspaceGitTool
  onClose: () => void
}) {
  const t = useTranslate()
  const { worktreePath, activeWorktreeId, operationStore } = model
  const [snapshot, setSnapshot] = useState<WorkspaceGitResult>()
  const [value, setValue] = useState('')
  const [url, setUrl] = useState('')
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const lock = useRef(false)
  const working = useAppStateValue((state) =>
    activeWorktreeId
      ? selectWorktreeAgentActivitySummary(state, activeWorktreeId).hasLiveWorking
      : false
  )
  const draft = operationStore.getState().draft
  const title = gitToolNames(t)[tool]
  const preview = tool === 'patch'
  const blocked =
    !preview &&
    (working ||
      model.isExecutingBulk ||
      model.isCommitting ||
      model.isRemoteOperationActive ||
      model.conflictOperation !== 'unknown')
  const hint = {
    reset: t(
      'components.workspaceGit.resetHint',
      'Enter the full ID of an ancestor commit. Move HEAD and keep the index and working files. This rewrites history.'
    ),
    tag: t('components.workspaceGit.tagHint', 'Create a lightweight tag at HEAD'),
    checkout: t(
      'components.workspaceGit.detachHint',
      'Detach HEAD at a tag or commit. Requires a clean workspace.'
    ),
    merge: t(
      'components.workspaceGit.mergeHint',
      'Enter the source branch. Requires a clean workspace.'
    ),
    stash: t(
      'components.workspaceGit.stashHint',
      'Save staged, unstaged and untracked files and clean the workspace.'
    ),
    unstash: t(
      'components.workspaceGit.applyHint',
      'Restore the index and files into a clean workspace. Keep the stash.'
    ),
    patch: t(
      'components.workspaceGit.patchHint',
      'Tracked changes against HEAD, including staged changes'
    ),
    remotes: t('components.workspaceGit.remoteHint', 'Existing remotes and new HTTPS remote'),
    amend: t(
      'components.workspaceGit.amendHint',
      'Replace the last commit with this message and staged changes. History will change.'
    )
  }[tool]
  useEffect(() => {
    if (!worktreePath) {
      return
    }
    let stale = false
    void window.api.git
      .workspaceTool({ worktreePath, tool })
      .then((result) => {
        if (stale) {
          return
        }
        setSnapshot(result)
        if (tool === 'amend') {
          setValue(operationStore.getState().draft.trim() || result.text.trim())
        }
      })
      .catch((err) => {
        if (!stale) {
          setError(readIpcErrorDetail(err) || String(err))
        }
      })
    return () => {
      stale = true
    }
  }, [worktreePath, tool, operationStore])
  const submit = async () => {
    if (!snapshot || !worktreePath || blocked || lock.current || !localGitTools(model)) {
      return
    }
    lock.current = true
    setPending(true)
    setError('')
    try {
      if (preview) {
        await navigator.clipboard.writeText(snapshot.text)
      } else {
        await window.api.git.workspaceTool({
          tool,
          worktreePath,
          run: { expectedHead: snapshot.head, value: value.trim(), url: url.trim() }
        })
        if (
          (tool === 'checkout' || tool === 'merge' || tool === 'reset' || tool === 'amend') &&
          model.activeRepo
        ) {
          void appStoreActions.fetchWorktrees(model.activeRepo.id, { executionHostId: 'local' })
        }
        if (tool === 'amend') {
          model.updateCommitDraft((current) =>
            current === draft && current.trim() === value.trim() ? '' : current
          )
        }
      }
      toast.success(preview ? t('components.workspaceGit.copied', 'Patch copied') : `${title} ✓`)
      onClose()
    } catch (err) {
      setError(readIpcErrorDetail(err) || String(err))
    } finally {
      if (!preview) {
        void model.refreshActiveGitStatusAfterMutation()
      }
      setPending(false)
      lock.current = false
    }
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !pending) {
          onClose()
        }
      }}
    >
      <DialogContent data-workspace-git-tool={tool}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            {model.branchName} · {snapshot?.head.slice(0, 8)} — {hint}
          </DialogDescription>
        </DialogHeader>
        {snapshot &&
          (preview || tool === 'amend' ? (
            <Textarea
              rows={8}
              aria-label={title}
              value={preview ? snapshot.text : value}
              readOnly={preview}
              onChange={(event) => setValue(event.target.value)}
              placeholder={t('components.workspaceGit.noPatch', 'No changes')}
            />
          ) : tool === 'unstash' ? (
            <div className="max-h-64 overflow-auto">
              {snapshot.text.trim()
                ? snapshot.text
                    .trim()
                    .split('\n')
                    .map((line) => {
                      const [id, label] = line.split('\t')
                      return (
                        <Button
                          key={id}
                          variant={value === id ? 'secondary' : 'ghost'}
                          size="sm"
                          className="w-full justify-start"
                          onClick={() => setValue(id)}
                        >
                          <span className="truncate">{label}</span>
                        </Button>
                      )
                    })
                : t('components.workspaceGit.noStash', 'No stashes')}
            </div>
          ) : (
            <>
              {tool === 'remotes' && (
                <p className="text-xs text-muted-foreground">
                  {snapshot.text.trim().split('\n').join(' · ')}
                </p>
              )}
              <Input
                aria-label={title}
                placeholder={tool === 'remotes' ? 'origin' : title}
                value={value}
                onChange={(event) => setValue(event.target.value)}
              />
              {tool === 'remotes' && (
                <Input
                  placeholder="https://…"
                  aria-label="HTTPS URL"
                  value={url}
                  onChange={(event) => setUrl(event.target.value)}
                />
              )}
            </>
          ))}
        {blocked && (
          <p className="text-xs text-status-warning-text">
            {t('components.workspaceGit.busy', 'Finish the current agent or Git operation first.')}
          </p>
        )}
        {error && (
          <p role="alert" className="max-h-32 overflow-auto text-xs text-destructive wrap-anywhere">
            {error}
          </p>
        )}
        <DialogFooter>
          <Button variant="outline" disabled={pending} onClick={onClose}>
            {t('components.workspaceGit.cancel', 'Cancel')}
          </Button>
          <Button
            disabled={
              blocked ||
              pending ||
              !snapshot ||
              (preview ? !snapshot.text : !value.trim()) ||
              (tool === 'remotes' && !url.trim())
            }
            onClick={submit}
          >
            {preview
              ? t('components.workspaceGit.copy', 'Copy patch')
              : tool === 'remotes'
                ? t('components.workspaceGit.add', 'Add remote')
                : title}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
