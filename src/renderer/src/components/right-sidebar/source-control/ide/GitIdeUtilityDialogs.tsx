import { useEffect, useRef, useState } from 'react'
import { Loader2, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { useTranslate } from '@/i18n/use-translate'
import { readIpcErrorDetail } from '@/runtime/errors/ipc-error'
import {
  refreshLocalGitAfterMutation,
  useGitIdeDialogStore,
  type GitIdeDialogRequest
} from '@/lib/source-control/ide/git-ide-dialog-store'
import type {
  GitIdeCompareRefResult,
  GitIdeCommitSummary
} from '../../../../../../shared/git/ide-sync/git-ide-sync-types'

type CompareRequest = Extract<GitIdeDialogRequest, { kind: 'compare' }>
type PromptRequest = Extract<GitIdeDialogRequest, { kind: 'prompt' }>
type ConfirmRequest = Extract<GitIdeDialogRequest, { kind: 'confirm' }>

function commitRows(commits: GitIdeCommitSummary[]): React.JSX.Element {
  if (commits.length === 0) {
    return <p className="text-xs text-muted-foreground">—</p>
  }
  return (
    <ul className="space-y-0.5">
      {commits.slice(0, 30).map((commit) => (
        <li key={commit.id} className="truncate text-xs" title={commit.subject}>
          <span className="font-mono text-2xs text-muted-foreground">{commit.shortId}</span>{' '}
          {commit.subject}
        </li>
      ))}
    </ul>
  )
}

export function GitCompareDialog({ request }: { request: CompareRequest }) {
  const t = useTranslate()
  const close = useGitIdeDialogStore((state) => state.close)
  const [result, setResult] = useState<GitIdeCompareRefResult | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const load = (): void => {
    setLoading(true)
    setError('')
    void window.api.git
      .ideCompareRef({
        worktreePath: request.worktreePath,
        worktreeId: request.worktreeId,
        ref: request.ref
      })
      .then(setResult)
      .catch((cause) => setError(readIpcErrorDetail(cause) ?? String(cause)))
      .finally(() => setLoading(false))
  }
  useEffect(load, [request.worktreePath, request.worktreeId, request.ref])
  return (
    <Dialog open onOpenChange={(open) => !open && close()}>
      <DialogContent
        className="flex max-h-[min(88vh,800px)] w-[min(820px,94vw)] max-w-none flex-col gap-0 overflow-hidden p-0 sm:max-w-none"
        data-testid="git-compare-dialog"
      >
        <DialogHeader className="shrink-0 border-b border-border p-4 pr-12">
          <DialogTitle>{t('gitIde.compare.title', 'Compare with current')}</DialogTitle>
          <DialogDescription>
            {t('gitIde.compare.direction', 'Current HEAD ↔ {{ref}}', { ref: request.label })}
          </DialogDescription>
        </DialogHeader>
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4 text-xs scrollbar-sleek">
          {loading ? (
            <p className="inline-flex items-center gap-2 text-muted-foreground">
              <Loader2 className="size-3.5 animate-spin" aria-hidden />
              {t('gitIde.loading', 'Loading…')}
            </p>
          ) : error ? (
            <p className="text-destructive wrap-anywhere" role="alert">
              {error}
            </p>
          ) : result ? (
            <>
              <div className="flex flex-wrap items-center gap-3">
                <span>
                  {t('gitIde.compare.ahead', 'Current only: {{count}}', {
                    count: result.ahead
                  })}
                </span>
                <span className="text-muted-foreground">
                  {t('gitIde.compare.behind', '{{ref}} only: {{count}}', {
                    ref: request.label,
                    count: result.behind
                  })}
                </span>
                <Button type="button" variant="ghost" size="xs" onClick={load}>
                  <RefreshCw className="size-3" aria-hidden />
                  {t('gitIde.refresh', 'Refresh')}
                </Button>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-md border border-border p-2">
                  <div className="mb-1 font-medium">
                    {t('gitIde.compare.currentCommits', 'Commits only in current')}
                  </div>
                  {commitRows(result.aheadCommits)}
                </div>
                <div className="rounded-md border border-border p-2">
                  <div className="mb-1 font-medium">
                    {t('gitIde.compare.refCommits', 'Commits only in {{ref}}', {
                      ref: request.label
                    })}
                  </div>
                  {commitRows(result.behindCommits)}
                </div>
              </div>
              <div className="rounded-md border border-border p-2">
                <div className="mb-1 font-medium">
                  {t('gitIde.compare.files', 'Different files ({{count}})', {
                    count: result.files.length
                  })}
                </div>
                <div className="max-h-48 overflow-auto scrollbar-sleek">
                  {result.files.map((file) => (
                    <div
                      key={`${file.status}:${file.path}`}
                      className="flex items-center gap-2 py-0.5"
                    >
                      <span className="w-6 shrink-0 font-mono text-2xs text-muted-foreground">
                        {file.status}
                      </span>
                      <span className="truncate font-mono" title={file.path}>
                        {file.path}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </>
          ) : null}
        </div>
        <DialogFooter className="shrink-0 border-t border-border p-3">
          <Button type="button" variant="outline" onClick={close}>
            {t('gitIde.close', 'Close')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function GitPromptDialog({ request }: { request: PromptRequest }) {
  const t = useTranslate()
  const close = useGitIdeDialogStore((state) => state.close)
  const [value, setValue] = useState(request.initialValue ?? '')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)
  useEffect(() => {
    inputRef.current?.focus()
  }, [])
  const submit = async (): Promise<void> => {
    const name = value.trim()
    if (!name || pending) {
      return
    }
    setPending(true)
    setError('')
    try {
      if (request.prompt === 'create-branch') {
        await window.api.git.ideBranchOp({
          worktreePath: request.worktreePath,
          worktreeId: request.worktreeId,
          action: 'create-branch',
          name,
          startRef: request.startRef
        })
      } else if (request.prompt === 'rename-branch' && request.oldName) {
        await window.api.git.ideBranchOp({
          worktreePath: request.worktreePath,
          worktreeId: request.worktreeId,
          action: 'rename-branch',
          name: request.oldName,
          newName: name
        })
      }
      refreshLocalGitAfterMutation(request.worktreeId, request.worktreePath, request.refresh)
      close()
    } catch (cause) {
      setError(readIpcErrorDetail(cause) ?? String(cause))
    } finally {
      setPending(false)
    }
  }
  return (
    <Dialog open onOpenChange={(open) => !open && !pending && close()}>
      <DialogContent className="max-w-md" data-testid="git-prompt-dialog">
        <DialogHeader>
          <DialogTitle>{request.title}</DialogTitle>
          {request.description ? (
            <DialogDescription>{request.description}</DialogDescription>
          ) : null}
        </DialogHeader>
        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault()
            void submit()
          }}
        >
          <label className="block space-y-1 text-xs">
            <span className="text-muted-foreground">{request.label}</span>
            <Input
              ref={inputRef}
              data-testid="git-prompt-input"
              value={value}
              onChange={(event) => setValue(event.target.value)}
              autoComplete="off"
              spellCheck={false}
            />
          </label>
          {error ? (
            <p className="text-xs text-destructive wrap-anywhere" role="alert">
              {error}
            </p>
          ) : null}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={pending} onClick={close}>
              {t('gitIde.cancel', 'Cancel')}
            </Button>
            <Button
              type="submit"
              disabled={pending || !value.trim()}
              data-testid="git-prompt-confirm"
            >
              {request.confirmLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export function GitConfirmDialog({ request }: { request: ConfirmRequest }) {
  const t = useTranslate()
  const close = useGitIdeDialogStore((state) => state.close)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const confirm = async (): Promise<void> => {
    if (pending) {
      return
    }
    setPending(true)
    setError('')
    try {
      await request.run()
      refreshLocalGitAfterMutation(request.worktreeId, request.worktreePath, request.refresh)
      close()
    } catch (cause) {
      refreshLocalGitAfterMutation(request.worktreeId, request.worktreePath, request.refresh)
      setError(readIpcErrorDetail(cause) ?? String(cause))
    } finally {
      setPending(false)
    }
  }
  return (
    <Dialog open onOpenChange={(open) => !open && !pending && close()}>
      <DialogContent className="max-w-lg" data-testid="git-confirm-dialog">
        <DialogHeader>
          <DialogTitle>{request.title}</DialogTitle>
          <DialogDescription className="whitespace-pre-line">{request.message}</DialogDescription>
        </DialogHeader>
        {error ? (
          <p className="text-xs text-destructive wrap-anywhere" role="alert">
            {error}
          </p>
        ) : null}
        <DialogFooter>
          <Button type="button" variant="outline" disabled={pending} onClick={close}>
            {t('gitIde.cancel', 'Cancel')}
          </Button>
          <Button
            type="button"
            variant={request.destructive ? 'destructive' : 'default'}
            disabled={pending}
            onClick={() => void confirm()}
            data-testid="git-confirm-action"
          >
            {request.confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
