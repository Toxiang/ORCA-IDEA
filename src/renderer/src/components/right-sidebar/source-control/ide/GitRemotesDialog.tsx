import { useEffect, useState } from 'react'
import { Check, Pencil, Plus, Trash2, X } from 'lucide-react'
import { toast } from 'sonner'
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
import type { GitIdeContext } from '../../../../../../shared/git/ide-sync/git-ide-sync-types'

type RemotesDialogRequest = Extract<GitIdeDialogRequest, { kind: 'remotes' }>

export function GitRemotesDialog({ request }: { request: RemotesDialogRequest }) {
  const t = useTranslate()
  const close = useGitIdeDialogStore((state) => state.close)
  const [context, setContext] = useState<GitIdeContext | null>(null)
  const [loading, setLoading] = useState(true)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [addName, setAddName] = useState('')
  const [addUrl, setAddUrl] = useState('')
  const [editing, setEditing] = useState<string | null>(null)
  const [editName, setEditName] = useState('')
  const [editUrl, setEditUrl] = useState('')
  const [removeName, setRemoveName] = useState<string | null>(null)

  useEffect(() => {
    let live = true
    setLoading(true)
    void window.api.git
      .ideContext({ worktreePath: request.worktreePath, worktreeId: request.worktreeId })
      .then((next) => {
        if (!live) {
          return
        }
        setContext(next)
        if (
          request.focusRemote &&
          next.remotes.some((entry) => entry.name === request.focusRemote)
        ) {
          if (request.focusAction === 'edit') {
            setEditing(request.focusRemote)
            setEditName(request.focusRemote)
            setEditUrl('')
          } else if (request.focusAction === 'remove') {
            setRemoveName(request.focusRemote)
          }
        }
      })
      .catch((cause) => {
        if (live) {
          setError(readIpcErrorDetail(cause) ?? String(cause))
        }
      })
      .finally(() => {
        if (live) {
          setLoading(false)
        }
      })
    return () => {
      live = false
    }
  }, [request.worktreePath, request.worktreeId, request.focusRemote, request.focusAction])

  const runMutation = async (
    action: 'fetch' | 'add' | 'set-url' | 'rename' | 'remove',
    args: { name: string; newName?: string; url?: string }
  ): Promise<boolean> => {
    setPending(true)
    setError('')
    try {
      const next = await window.api.git.ideRemoteMutation({
        worktreePath: request.worktreePath,
        worktreeId: request.worktreeId,
        action,
        ...args
      })
      setContext(next)
      refreshLocalGitAfterMutation(request.worktreeId, request.worktreePath, request.refresh)
      return true
    } catch (cause) {
      setError(readIpcErrorDetail(cause) ?? String(cause))
      return false
    } finally {
      setPending(false)
    }
  }

  const submitAdd = async (): Promise<void> => {
    if (!addName.trim() || !addUrl.trim()) {
      return
    }
    if (await runMutation('add', { name: addName.trim(), url: addUrl.trim() })) {
      setAddName('')
      setAddUrl('')
      toast.success(t('gitIde.remotes.added', 'Remote added'))
    }
  }
  const startEdit = (name: string, url: string): void => {
    setEditing(name)
    setEditName(name)
    setEditUrl('')
    setRemoveName(null)
    setError('')
    void url
  }
  const saveEdit = async (original: string): Promise<void> => {
    const nextName = editName.trim()
    const nextUrl = editUrl.trim()
    if (!nextName || (nextName === original && !nextUrl)) {
      return
    }
    let finalName = original
    if (nextName !== original) {
      if (!(await runMutation('rename', { name: original, newName: nextName }))) {
        return
      }
      finalName = nextName
    }
    if (nextUrl && !(await runMutation('set-url', { name: finalName, url: nextUrl }))) {
      return
    }
    setEditing(null)
    setEditName('')
    setEditUrl('')
    toast.success(t('gitIde.remotes.updated', 'Remote updated'))
  }
  const confirmRemove = async (name: string): Promise<void> => {
    if (await runMutation('remove', { name })) {
      setRemoveName(null)
      toast.success(
        t('gitIde.remotes.removed', 'Removed remote {{name}} from this repository', { name })
      )
    }
  }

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
        data-testid="git-remotes-dialog"
      >
        <DialogHeader className="shrink-0 border-b border-border p-4 pr-12">
          <DialogTitle>{t('gitIde.remotes.title', 'Manage remotes')}</DialogTitle>
          <DialogDescription>
            {t(
              'gitIde.remotes.description',
              'Remote configuration is stored only in this repository. Removing a remote does not delete the server repository or its branches.'
            )}
          </DialogDescription>
        </DialogHeader>
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4 scrollbar-sleek">
          {error ? (
            <p className="text-xs text-destructive wrap-anywhere" role="alert">
              {error}
            </p>
          ) : null}
          {loading ? (
            <p className="text-xs text-muted-foreground">{t('gitIde.loading', 'Loading…')}</p>
          ) : (
            <div className="space-y-2">
              {(context?.remotes ?? []).length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  {t('gitIde.remotes.none', 'No remotes configured')}
                </p>
              ) : (
                (context?.remotes ?? []).map((entry) => (
                  <div
                    key={entry.name}
                    className="rounded-md border border-border p-2 text-xs"
                    data-git-remote-row={entry.name}
                  >
                    {editing === entry.name ? (
                      <div className="space-y-2">
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          <label className="space-y-1">
                            <span className="text-muted-foreground">
                              {t('gitIde.remotes.name', 'Remote name')}
                            </span>
                            <Input
                              data-testid="git-remote-edit-name"
                              className="h-7 text-xs"
                              value={editName}
                              onChange={(event) => setEditName(event.target.value)}
                            />
                          </label>
                          <label className="space-y-1">
                            <span className="text-muted-foreground">
                              {t('gitIde.remotes.newUrl', 'New URL (leave blank to keep)')}
                            </span>
                            <Input
                              data-testid="git-remote-edit-url"
                              className="h-7 text-xs"
                              value={editUrl}
                              onChange={(event) => setEditUrl(event.target.value)}
                              placeholder={entry.url}
                            />
                          </label>
                        </div>
                        <div className="flex gap-2">
                          <Button
                            type="button"
                            size="xs"
                            disabled={pending}
                            onClick={() => void saveEdit(entry.name)}
                            data-testid="git-remote-edit-save"
                          >
                            <Check className="size-3" aria-hidden />
                            {t('gitIde.save', 'Save')}
                          </Button>
                          <Button
                            type="button"
                            size="xs"
                            variant="ghost"
                            disabled={pending}
                            onClick={() => setEditing(null)}
                          >
                            <X className="size-3" aria-hidden />
                            {t('gitIde.cancel', 'Cancel')}
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex min-w-0 items-center gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="font-medium">{entry.name}</div>
                          <div
                            className="truncate font-mono text-2xs text-muted-foreground"
                            title={entry.url}
                          >
                            {entry.url}
                          </div>
                        </div>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-xs"
                          title={t('gitIde.remotes.edit', 'Edit remote')}
                          aria-label={t('gitIde.remotes.editRemote', 'Edit remote {{name}}', {
                            name: entry.name
                          })}
                          disabled={pending}
                          onClick={() => startEdit(entry.name, entry.url)}
                          data-git-remote-edit={entry.name}
                        >
                          <Pencil className="size-3.5" aria-hidden />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-xs"
                          title={t('gitIde.remotes.remove', 'Remove remote')}
                          aria-label={t('gitIde.remotes.removeRemote', 'Remove remote {{name}}', {
                            name: entry.name
                          })}
                          disabled={pending}
                          onClick={() => {
                            setRemoveName(entry.name)
                            setEditing(null)
                          }}
                          data-git-remote-remove={entry.name}
                        >
                          <Trash2 className="size-3.5" aria-hidden />
                        </Button>
                      </div>
                    )}
                    {removeName === entry.name ? (
                      <div className="mt-2 rounded-md border border-destructive/40 p-2">
                        <p className="text-destructive">
                          {t(
                            'gitIde.remotes.removeConfirm',
                            'Remove local remote {{name}} and its remote-tracking refs? The server repository and branches stay untouched.',
                            { name: entry.name }
                          )}
                        </p>
                        <div className="mt-2 flex gap-2">
                          <Button
                            type="button"
                            size="xs"
                            variant="destructive"
                            disabled={pending}
                            onClick={() => void confirmRemove(entry.name)}
                            data-testid="git-remote-remove-confirm"
                          >
                            {t('gitIde.remotes.removeConfirmAction', 'Remove local remote')}
                          </Button>
                          <Button
                            type="button"
                            size="xs"
                            variant="ghost"
                            disabled={pending}
                            onClick={() => setRemoveName(null)}
                          >
                            {t('gitIde.cancel', 'Cancel')}
                          </Button>
                        </div>
                      </div>
                    ) : null}
                  </div>
                ))
              )}
            </div>
          )}
          <div className="rounded-md border border-border p-2">
            <div className="mb-1.5 text-xs font-medium">
              {t('gitIde.remotes.addTitle', 'Add remote')}
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,140px)_minmax(0,1fr)_auto]">
              <Input
                data-testid="git-remote-add-name"
                className="h-7 text-xs"
                value={addName}
                onChange={(event) => setAddName(event.target.value)}
                placeholder={t('gitIde.remotes.name', 'Remote name')}
                aria-label={t('gitIde.remotes.name', 'Remote name')}
              />
              <Input
                data-testid="git-remote-add-url"
                className="h-7 text-xs"
                value={addUrl}
                onChange={(event) => setAddUrl(event.target.value)}
                placeholder={t('gitIde.remotes.url', 'HTTPS, SSH, or local path URL')}
                aria-label={t('gitIde.remotes.url', 'HTTPS, SSH, or local path URL')}
              />
              <Button
                type="button"
                size="xs"
                disabled={pending || !addName.trim() || !addUrl.trim()}
                onClick={() => void submitAdd()}
                data-testid="git-remote-add-submit"
              >
                <Plus className="size-3" aria-hidden />
                {t('gitIde.remotes.add', 'Add')}
              </Button>
            </div>
          </div>
        </div>
        <DialogFooter className="shrink-0 border-t border-border p-3">
          <Button type="button" variant="outline" disabled={pending} onClick={close}>
            {t('gitIde.close', 'Close')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
