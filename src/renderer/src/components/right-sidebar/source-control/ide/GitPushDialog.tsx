import { useEffect, useMemo, useRef, useState } from 'react'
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
import { useTranslate } from '@/i18n/use-translate'
import { readIpcErrorDetail } from '@/runtime/errors/ipc-error'
import {
  refreshLocalGitAfterMutation,
  useGitIdeDialogStore,
  type GitIdeDialogRequest
} from '@/lib/source-control/ide/git-ide-dialog-store'
import type {
  GitIdeContext,
  GitPushPreview,
  GitPushTagMode
} from '../../../../../../shared/git/ide-sync/git-ide-sync-types'
import { GitPushCommitPreview } from './GitPushCommitPreview'
import { GitPushControls } from './GitPushControls'
import { GitPushCommitList } from './GitPushCommitList'

type PushDialogRequest = Extract<GitIdeDialogRequest, { kind: 'push' }>
const NEW_TARGET = '__new__'

export function GitPushDialog({ request }: { request: PushDialogRequest }) {
  const t = useTranslate()
  const close = useGitIdeDialogStore((state) => state.close)
  const [context, setContext] = useState<GitIdeContext | null>(null)
  const [localBranch, setLocalBranch] = useState(request.localBranch ?? '')
  const [remote, setRemote] = useState(request.remote ?? '')
  const [targetBranch, setTargetBranch] = useState(
    request.targetBranch ?? request.localBranch ?? ''
  )
  const [creatingNew, setCreatingNew] = useState(false)
  const [preview, setPreview] = useState<GitPushPreview | null>(null)
  const [selectedCommitId, setSelectedCommitId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [fetching, setFetching] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [forceWithLease, setForceWithLease] = useState(request.forceIntent === true)
  const [confirmForce, setConfirmForce] = useState(false)
  const [setUpstream, setSetUpstream] = useState(false)
  const [tagMode, setTagMode] = useState<GitPushTagMode>('none')
  const [reload, setReload] = useState(0)
  const seq = useRef(0)

  useEffect(() => {
    let live = true
    setError('')
    void window.api.git
      .ideContext({ worktreePath: request.worktreePath, worktreeId: request.worktreeId })
      .then((next) => {
        if (!live) {
          return
        }
        setContext(next)
        const chosenLocal =
          request.localBranch || next.currentBranch || next.localBranches[0]?.name || ''
        const info = next.localBranches.find((branch) => branch.name === chosenLocal)
        const chosenRemote =
          request.remote ||
          info?.upstreamRemote ||
          next.remotes.find((entry) => entry.name === 'origin')?.name ||
          next.remotes[0]?.name ||
          ''
        const chosenTarget = request.targetBranch || chosenLocal
        setLocalBranch(chosenLocal)
        setRemote(chosenRemote)
        setTargetBranch(chosenTarget)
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
  }, [
    request.worktreePath,
    request.worktreeId,
    request.localBranch,
    request.remote,
    request.targetBranch
  ])

  useEffect(() => {
    const branch = targetBranch.trim()
    if (!context || !localBranch || !remote || !branch) {
      setPreview(null)
      setLoading(false)
      return
    }
    const id = ++seq.current
    setLoading(true)
    setPreview(null)
    setSelectedCommitId(null)
    setConfirmForce(false)
    const timer = window.setTimeout(
      () => {
        void window.api.git
          .idePushPreview({
            worktreePath: request.worktreePath,
            worktreeId: request.worktreeId,
            localBranch,
            remote,
            targetBranch: branch
          })
          .then((next) => {
            if (id !== seq.current) {
              return
            }
            setPreview(next)
            setError('')
            setSelectedCommitId(next.commits[0]?.id ?? null)
          })
          .catch((cause) => {
            if (id === seq.current) {
              setError(readIpcErrorDetail(cause) ?? String(cause))
            }
          })
          .finally(() => {
            if (id === seq.current) {
              setLoading(false)
            }
          })
      },
      creatingNew ? 300 : 0
    )
    return () => window.clearTimeout(timer)
  }, [
    context,
    localBranch,
    remote,
    targetBranch,
    creatingNew,
    reload,
    request.worktreePath,
    request.worktreeId
  ])

  const remoteOptions = useMemo(() => {
    const names = new Set(
      (context?.remoteBranches ?? [])
        .filter((branch) => branch.remote === remote)
        .map((branch) => branch.name)
    )
    if (localBranch) {
      names.add(localBranch)
    }
    if (targetBranch.trim()) {
      names.add(targetBranch.trim())
    }
    return [...names].sort()
  }, [context, remote, localBranch, targetBranch])
  const remoteBranchNames = new Set(
    (context?.remoteBranches ?? [])
      .filter((branch) => branch.remote === remote)
      .map((branch) => branch.name)
  )

  const clearPreview = (): void => {
    seq.current++
    setPreview(null)
    setSelectedCommitId(null)
    setError('')
    setConfirmForce(false)
  }
  const changeRemote = (nextRemote: string): void => {
    clearPreview()
    setRemote(nextRemote)
  }
  const changeTargetSelect = (value: string): void => {
    clearPreview()
    if (value === NEW_TARGET) {
      setCreatingNew(true)
      setTargetBranch('')
      return
    }
    setCreatingNew(false)
    setTargetBranch(value)
  }
  const changeTargetInput = (value: string): void => {
    clearPreview()
    setTargetBranch(value)
  }
  const fetchRemote = async (): Promise<void> => {
    if (!remote) {
      return
    }
    setFetching(true)
    setError('')
    try {
      await window.api.git.ideRemoteMutation({
        worktreePath: request.worktreePath,
        worktreeId: request.worktreeId,
        action: 'fetch',
        name: remote
      })
      refreshLocalGitAfterMutation(request.worktreeId, request.worktreePath, request.refresh)
      setReload((value) => value + 1)
    } catch (cause) {
      setError(readIpcErrorDetail(cause) ?? String(cause))
    } finally {
      setFetching(false)
    }
  }

  const canForce = preview?.forceAllowed === true
  const effectiveForce = forceWithLease && canForce
  const confirm = async (): Promise<void> => {
    if (!preview || !preview.canPush || pending || (effectiveForce && !confirmForce)) {
      return
    }
    setPending(true)
    setError('')
    try {
      await window.api.git.idePush({
        worktreePath: request.worktreePath,
        worktreeId: request.worktreeId,
        token: preview.token,
        localBranch,
        localOid: preview.localOid,
        remote,
        targetBranch: preview.targetBranch,
        forceWithLease: effectiveForce,
        setUpstream,
        tagMode
      })
      const afterSuccess = request.afterSuccess
      refreshLocalGitAfterMutation(request.worktreeId, request.worktreePath, request.refresh)
      close()
      toast.success(
        t('gitIde.push.completed', 'Pushed {{branch}} to {{target}}', {
          branch: localBranch,
          target: `${remote}/${preview.targetBranch}`
        })
      )
      if (afterSuccess) {
        void Promise.resolve(afterSuccess()).catch((cause) => {
          toast.error(readIpcErrorDetail(cause) ?? String(cause))
        })
      }
    } catch (cause) {
      setError(readIpcErrorDetail(cause) ?? String(cause))
      setPreview(null)
      setSelectedCommitId(null)
      setConfirmForce(false)
    } finally {
      setPending(false)
    }
  }

  const selectedCommit = preview?.commits.find((commit) => commit.id === selectedCommitId)
  const title = request.publish
    ? t('gitIde.push.publishTitle', 'Publish branch')
    : t('gitIde.push.title', 'Push')
  const direction = `${localBranch || t('gitIde.unknown', 'unknown')} → ${
    remote || t('gitIde.unknown', 'unknown')
  }/${targetBranch || t('gitIde.unknown', 'unknown')}`
  const branchNote =
    context && localBranch && localBranch !== context.currentBranch
      ? t(
          'gitIde.push.otherBranchNote',
          'Source is {{branch}}. The checked-out branch {{current}} is not changed.',
          {
            branch: localBranch,
            current: context.currentBranch ?? t('gitIde.detached', 'Detached HEAD')
          }
        )
      : ''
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
        className="flex max-h-[min(88vh,860px)] w-[min(1120px,94vw)] max-w-none flex-col gap-0 overflow-hidden p-0 sm:max-w-none"
        data-testid="git-push-dialog"
      >
        <DialogHeader className="shrink-0 border-b border-border p-4 pr-12">
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription data-testid="git-push-direction">{direction}</DialogDescription>
        </DialogHeader>
        {request.justCommitted ? (
          <div
            className="shrink-0 border-b border-border bg-muted/40 px-4 py-2 text-xs text-muted-foreground"
            data-testid="git-push-just-committed"
          >
            {t(
              'gitIde.push.justCommitted',
              'The local commit is saved. Cancel only cancels this push.'
            )}
          </div>
        ) : null}
        {request.note ? (
          <div
            className="shrink-0 border-b border-border bg-muted/40 px-4 py-2 text-xs text-muted-foreground"
            data-testid="git-push-note"
          >
            {request.note}
          </div>
        ) : null}
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto scrollbar-sleek md:grid md:grid-cols-[minmax(340px,390px)_minmax(0,1fr)] md:overflow-hidden">
          <div className="flex min-h-0 flex-col border-b border-border md:overflow-hidden md:border-r md:border-b-0">
            <GitPushControls
              worktreePath={request.worktreePath}
              localBranch={localBranch}
              branchNote={branchNote}
              context={context}
              remote={remote}
              onRemoteChange={changeRemote}
              creatingNew={creatingNew}
              targetBranch={targetBranch}
              onTargetSelectChange={changeTargetSelect}
              onTargetInputChange={changeTargetInput}
              remoteOptions={remoteOptions}
              remoteBranchNames={remoteBranchNames}
              loading={loading}
              preview={preview}
              error={error}
              pending={pending}
              onRepreview={() => {
                setError('')
                setReload((value) => value + 1)
              }}
              tagMode={tagMode}
              onTagModeChange={setTagMode}
              setUpstream={setUpstream}
              onSetUpstreamChange={setSetUpstream}
              effectiveForce={effectiveForce}
              onForceChange={(value) => setForceWithLease(value)}
              confirmForce={confirmForce}
              onConfirmForceChange={setConfirmForce}
            />
            <GitPushCommitList
              loading={loading}
              preview={preview}
              selectedCommitId={selectedCommitId}
              onSelectCommit={setSelectedCommitId}
              remote={remote}
              fetching={fetching}
              pending={pending}
              onFetch={fetchRemote}
            />
          </div>
          <div className="flex min-h-80 flex-col overflow-hidden border-t border-border md:min-h-0 md:border-t-0">
            <GitPushCommitPreview
              worktreeId={request.worktreeId}
              worktreePath={request.worktreePath}
              commitOid={selectedCommitId}
              commitSubject={selectedCommit?.subject}
            />
          </div>
        </div>
        <DialogFooter className="shrink-0 gap-2 border-t border-border p-3">
          <Button type="button" variant="outline" disabled={pending} onClick={close}>
            {t('gitIde.cancel', 'Cancel')}
          </Button>
          <Button
            type="button"
            disabled={
              loading ||
              pending ||
              !preview ||
              !preview.canPush ||
              (effectiveForce && !confirmForce)
            }
            onClick={() => void confirm()}
            data-testid="git-push-confirm"
          >
            {effectiveForce
              ? t('gitIde.push.forceConfirmAction', 'Force push with lease')
              : request.publish
                ? t('gitIde.push.publishAction', 'Publish')
                : t('gitIde.push.confirm', 'Push')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
