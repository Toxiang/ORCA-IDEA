import { useCallback, useEffect, useRef, useState } from 'react'
import { RefreshCw } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { useTranslate } from '@/i18n/use-translate'
import { readIpcErrorDetail } from '@/runtime/errors/ipc-error'
import {
  refreshLocalGitAfterMutation,
  useGitIdeDialogStore,
  type GitIdeDialogRequest
} from '@/lib/source-control/ide/git-ide-dialog-store'
import type {
  GitIdeContext,
  GitPullPreview,
  GitPullStrategy
} from '../../../../../../shared/git/ide-sync/git-ide-sync-types'
import { GitPullPreviewPanel } from './GitPullPreviewPanel'

type PullDialogRequest = Extract<GitIdeDialogRequest, { kind: 'pull' }>

export function GitPullDialog({ request }: { request: PullDialogRequest }) {
  const t = useTranslate()
  const close = useGitIdeDialogStore((state) => state.close)
  const [context, setContext] = useState<GitIdeContext | null>(null)
  const [remote, setRemote] = useState(request.remote ?? '')
  const [sourceBranch, setSourceBranch] = useState(request.sourceBranch ?? '')
  const [strategy, setStrategy] = useState<GitPullStrategy>(request.strategy ?? 'merge')
  const [preview, setPreview] = useState<GitPullPreview | null>(null)
  const [loading, setLoading] = useState(true)
  const [fetching, setFetching] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const seq = useRef(0)

  useEffect(() => {
    let live = true
    setLoading(true)
    setError('')
    void window.api.git
      .ideContext({ worktreePath: request.worktreePath, worktreeId: request.worktreeId })
      .then((next) => {
        if (!live) {
          return
        }
        setContext(next)
        const current = next.localBranches.find((branch) => branch.name === next.currentBranch)
        const chosenRemote =
          request.remote ||
          (request.mode === 'update' ? current?.upstreamRemote : null) ||
          current?.upstreamRemote ||
          next.remotes.find((entry) => entry.name === 'origin')?.name ||
          next.remotes[0]?.name ||
          ''
        const branches = next.remoteBranches
          .filter((branch) => branch.remote === chosenRemote)
          .map((branch) => branch.name)
        const chosenBranch =
          request.sourceBranch ||
          (current?.upstreamRemote === chosenRemote ? current.upstreamBranch : null) ||
          (next.currentBranch && branches.includes(next.currentBranch)
            ? next.currentBranch
            : branches[0]) ||
          next.currentBranch ||
          ''
        setRemote(chosenRemote)
        setSourceBranch(chosenBranch)
      })
      .catch((cause) => {
        if (live) {
          setError(readIpcErrorDetail(cause) ?? String(cause))
          setLoading(false)
        }
      })
    return () => {
      live = false
    }
  }, [request.worktreePath, request.worktreeId, request.remote, request.sourceBranch, request.mode])

  const runPreview = useCallback(
    async (nextRemote = remote, nextBranch = sourceBranch) => {
      if (!nextRemote || !nextBranch) {
        setPreview(null)
        setLoading(false)
        return
      }
      const id = ++seq.current
      setLoading(true)
      setError('')
      setPreview(null)
      try {
        const next = await window.api.git.idePullPreview({
          worktreePath: request.worktreePath,
          worktreeId: request.worktreeId,
          remote: nextRemote,
          sourceBranch: nextBranch
        })
        if (id === seq.current) {
          setPreview(next)
        }
      } catch (cause) {
        if (id === seq.current) {
          setError(readIpcErrorDetail(cause) ?? String(cause))
        }
      } finally {
        if (id === seq.current) {
          setLoading(false)
        }
      }
    },
    [request.worktreePath, request.worktreeId, remote, sourceBranch]
  )

  useEffect(() => {
    if (!context || !remote || !sourceBranch) {
      return
    }
    void runPreview(remote, sourceBranch)
  }, [context, remote, sourceBranch, runPreview])

  const updateRemote = (nextRemote: string): void => {
    setRemote(nextRemote)
    const branches = (context?.remoteBranches ?? [])
      .filter((branch) => branch.remote === nextRemote)
      .map((branch) => branch.name)
    const nextBranch =
      context?.currentBranch && branches.includes(context.currentBranch)
        ? context.currentBranch
        : (branches[0] ?? context?.currentBranch ?? '')
    setSourceBranch(nextBranch)
  }

  const fetchRemote = async (): Promise<void> => {
    if (!remote) {
      return
    }
    setFetching(true)
    try {
      await window.api.git.ideRemoteMutation({
        worktreePath: request.worktreePath,
        worktreeId: request.worktreeId,
        action: 'fetch',
        name: remote
      })
      refreshLocalGitAfterMutation(request.worktreeId, request.worktreePath, request.refresh)
      await runPreview()
    } catch (cause) {
      setError(readIpcErrorDetail(cause) ?? String(cause))
    } finally {
      setFetching(false)
    }
  }

  const confirm = async (): Promise<void> => {
    if (!preview || !preview.canPull || pending) {
      return
    }
    setPending(true)
    setError('')
    try {
      await window.api.git.idePull({
        worktreePath: request.worktreePath,
        worktreeId: request.worktreeId,
        token: preview.token,
        head: preview.head,
        remote,
        sourceBranch,
        strategy
      })
      refreshLocalGitAfterMutation(request.worktreeId, request.worktreePath, request.refresh)
      toast.success(
        t('gitIde.pull.completed', 'Pulled {{source}} into {{branch}}', {
          source: `${remote}/${sourceBranch}`,
          branch: preview.branch
        })
      )
      close()
    } catch (cause) {
      setError(readIpcErrorDetail(cause) ?? String(cause))
      setPreview(null)
    } finally {
      setPending(false)
    }
  }

  const remoteBranches = new Set(
    (context?.remoteBranches ?? [])
      .filter((branch) => branch.remote === remote)
      .map((branch) => branch.name)
  )
  if (sourceBranch) {
    remoteBranches.add(sourceBranch)
  }
  const branchOptions = [...remoteBranches].sort()
  const updateMode = request.mode === 'update'
  const direction = preview
    ? t('gitIde.pull.direction', 'Pull {{source}} into {{branch}}', {
        source: `${preview.remote}/${preview.sourceBranch}`,
        branch: preview.branch
      })
    : t('gitIde.pull.directionPending', 'Choose a remote and source branch to pull')
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !pending) {
          close()
        }
      }}
    >
      <DialogContent
        className="flex max-h-[min(88vh,760px)] w-[min(720px,94vw)] max-w-none flex-col gap-0 overflow-hidden p-0 sm:max-w-none"
        data-testid="git-pull-dialog"
      >
        <DialogHeader className="shrink-0 border-b border-border p-4 pr-12">
          <DialogTitle>
            {updateMode
              ? t('gitIde.update.title', 'Update project')
              : t('gitIde.pull.title', 'Pull')}
          </DialogTitle>
          <DialogDescription>{direction}</DialogDescription>
        </DialogHeader>
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4 scrollbar-sleek">
          <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
            <div className="min-w-0 rounded-md border border-border p-2">
              <div className="text-muted-foreground">{t('gitIde.repo', 'Repository')}</div>
              <div className="mt-1 truncate font-mono" title={request.worktreePath}>
                {request.worktreePath}
              </div>
            </div>
            <div className="min-w-0 rounded-md border border-border p-2">
              <div className="text-muted-foreground">{t('gitIde.localBranch', 'Local branch')}</div>
              <div className="mt-1 truncate font-mono">
                {context?.currentBranch ?? t('gitIde.detached', 'Detached HEAD')}
              </div>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <div className="space-y-1">
              <label className="text-xs text-muted-foreground" htmlFor="git-pull-remote">
                {t('gitIde.remote', 'Remote')}
              </label>
              <Select value={remote} onValueChange={updateRemote} disabled={!context}>
                <SelectTrigger id="git-pull-remote" size="sm" data-testid="git-pull-remote">
                  <SelectValue placeholder={t('gitIde.chooseRemote', 'Choose remote')} />
                </SelectTrigger>
                <SelectContent>
                  {(context?.remotes ?? []).map((entry) => (
                    <SelectItem key={entry.name} value={entry.name}>
                      {entry.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <label className="text-xs text-muted-foreground" htmlFor="git-pull-source">
                {t('gitIde.pull.sourceBranch', 'Source branch')}
              </label>
              <Select
                value={sourceBranch}
                onValueChange={setSourceBranch}
                disabled={!remote || branchOptions.length === 0}
              >
                <SelectTrigger id="git-pull-source" size="sm" data-testid="git-pull-source">
                  <SelectValue placeholder={t('gitIde.pull.chooseSource', 'Choose branch')} />
                </SelectTrigger>
                <SelectContent>
                  {branchOptions.map((name) => (
                    <SelectItem key={name} value={name}>
                      {name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <label className="text-xs text-muted-foreground" htmlFor="git-pull-strategy">
                {t('gitIde.pull.strategy', 'Strategy')}
              </label>
              <Select
                value={strategy}
                onValueChange={(value) => setStrategy(value as GitPullStrategy)}
              >
                <SelectTrigger id="git-pull-strategy" size="sm" data-testid="git-pull-strategy">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="merge">{t('gitIde.pull.merge', 'Merge')}</SelectItem>
                  <SelectItem value="rebase">{t('gitIde.pull.rebase', 'Rebase')}</SelectItem>
                  <SelectItem value="ff-only">
                    {t('gitIde.pull.ffOnly', 'Fast-forward only')}
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          {error ? (
            <div className="space-y-1">
              <p
                className="text-xs text-destructive wrap-anywhere"
                role="alert"
                data-testid="git-pull-error"
              >
                {error}
              </p>
              {!preview ? (
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  disabled={loading || pending}
                  onClick={() => void runPreview()}
                  data-testid="git-pull-repreview"
                >
                  {t('gitIde.pull.repreview', 'Preview again')}
                </Button>
              ) : null}
            </div>
          ) : null}
          <GitPullPreviewPanel loading={loading} preview={preview} />
        </div>
        <DialogFooter className="shrink-0 flex-wrap gap-2 border-t border-border p-3">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={!remote || fetching || pending}
            onClick={() => void fetchRemote()}
            data-testid="git-pull-fetch"
          >
            <RefreshCw className={fetching ? 'size-3.5 animate-spin' : 'size-3.5'} aria-hidden />
            {t('gitIde.fetchRemote', 'Fetch remote')}
          </Button>
          <Button type="button" variant="outline" disabled={pending} onClick={close}>
            {t('gitIde.cancel', 'Cancel')}
          </Button>
          <Button
            type="button"
            disabled={loading || pending || !preview || !preview.canPull}
            onClick={() => void confirm()}
            data-testid="git-pull-confirm"
          >
            {updateMode
              ? t('gitIde.update.confirm', 'Update project')
              : t('gitIde.pull.confirm', 'Pull')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
