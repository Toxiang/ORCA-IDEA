import { useEffect, useRef, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { FileTypeIcon } from '@/components/icons/FileTypeIcon'
import { useTranslate } from '@/i18n/use-translate'
import { readIpcErrorDetail } from '@/runtime/errors/ipc-error'
import type { GitIdeCommitPreview } from '../../../../../../shared/git/ide-sync/git-ide-sync-types'

export function GitPushCommitPreview({
  worktreeId,
  worktreePath,
  commitOid,
  commitSubject
}: {
  worktreeId: string
  worktreePath: string
  commitOid: string | null
  commitSubject?: string
}): React.JSX.Element {
  const t = useTranslate()
  const [preview, setPreview] = useState<GitIdeCommitPreview | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const seq = useRef(0)
  useEffect(() => {
    if (!commitOid) {
      setPreview(null)
      setLoading(false)
      setError('')
      return
    }
    const id = ++seq.current
    setPreview(null)
    setLoading(true)
    setError('')
    void window.api.git
      .ideCommitPreview({ worktreeId, worktreePath, commitOid })
      .then((next) => {
        if (id === seq.current) {
          setPreview(next)
        }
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
  }, [worktreeId, worktreePath, commitOid])
  if (!commitOid) {
    return (
      <div className="flex flex-1 items-center justify-center p-6 text-xs text-muted-foreground">
        {t('gitIde.push.selectCommit', 'Select a commit to preview its files and diff')}
      </div>
    )
  }
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden" data-testid="git-push-preview">
      <div className="shrink-0 border-b border-border px-3 py-2 text-xs font-medium">
        <div className="truncate">{commitSubject ?? commitOid.slice(0, 10)}</div>
        <div className="mt-0.5 font-mono text-2xs text-muted-foreground">{commitOid}</div>
      </div>
      {loading ? (
        <div className="flex items-center gap-2 p-4 text-xs text-muted-foreground">
          <Loader2 className="size-3.5 animate-spin" aria-hidden />
          {t('gitIde.loading', 'Loading…')}
        </div>
      ) : error ? (
        <p className="p-3 text-xs text-destructive wrap-anywhere" role="alert">
          {error}
        </p>
      ) : preview ? (
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
          <div
            className="max-h-40 shrink-0 overflow-auto border-b border-border p-2 scrollbar-sleek"
            data-testid="git-push-file-list"
          >
            <div className="px-1 pb-1 text-2xs font-medium text-muted-foreground uppercase">
              {t('gitIde.push.changedFiles', 'Changed files ({{count}})', {
                count: preview.files.length
              })}
            </div>
            {preview.files.length === 0 ? (
              <p className="px-1 py-1 text-xs text-muted-foreground">
                {t('gitIde.push.noFiles', 'No changed files reported')}
              </p>
            ) : (
              <ul className="space-y-0.5">
                {preview.files.map((file) => (
                  <li
                    key={`${file.status}:${file.path}`}
                    data-git-push-file={file.path}
                    className="flex min-w-0 items-center gap-2 rounded-sm px-1 py-0.5 text-xs hover:bg-accent"
                  >
                    <span className="w-6 shrink-0 font-mono text-2xs text-muted-foreground">
                      {file.status}
                    </span>
                    <FileTypeIcon filePath={file.path} className="size-3.5 shrink-0" />
                    <span className="truncate font-mono" title={file.path}>
                      {file.path}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div
            className="min-h-0 flex-1 overflow-auto p-2 scrollbar-sleek"
            data-testid="git-push-diff"
          >
            {preview.patch ? (
              <pre className="whitespace-pre font-mono text-2xs leading-relaxed">
                {preview.patch}
              </pre>
            ) : (
              <p className="text-xs text-muted-foreground">
                {t('gitIde.push.noDiff', 'No textual diff for this commit')}
              </p>
            )}
            {preview.truncated ? (
              <p className="mt-2 text-2xs text-muted-foreground">
                {t('gitIde.push.diffTruncated', 'Diff truncated for preview')}
              </p>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  )
}
