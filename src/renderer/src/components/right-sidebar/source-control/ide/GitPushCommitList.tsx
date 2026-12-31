import { GitCommitHorizontal, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import type { GitPushPreview } from '../../../../../../shared/git/ide-sync/git-ide-sync-types'

export function GitPushCommitList({
  loading,
  preview,
  selectedCommitId,
  onSelectCommit,
  remote,
  fetching,
  pending,
  onFetch
}: {
  loading: boolean
  preview: GitPushPreview | null
  selectedCommitId: string | null
  onSelectCommit: (commitId: string) => void
  remote: string
  fetching: boolean
  pending: boolean
  onFetch: () => void | Promise<void>
}) {
  const t = useTranslate()
  return (
    <div className="flex max-h-64 min-h-0 flex-1 flex-col overflow-hidden md:max-h-none">
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border px-3 py-2 text-xs font-medium">
        <span>
          {t('gitIde.push.commitList', 'Commits to push ({{count}})', {
            count: preview?.commits.length ?? 0
          })}
        </span>
        <Button
          type="button"
          variant="ghost"
          size="xs"
          disabled={!remote || fetching || pending}
          onClick={() => void onFetch()}
          data-testid="git-push-fetch"
        >
          <RefreshCw className={fetching ? 'size-3 animate-spin' : 'size-3'} aria-hidden />
          {t('gitIde.fetchRemote', 'Fetch remote')}
        </Button>
      </div>
      <div
        className="min-h-0 flex-1 space-y-0.5 overflow-auto p-1.5 scrollbar-sleek"
        data-testid="git-push-commit-list"
      >
        {loading ? (
          <p className="p-2 text-xs text-muted-foreground">{t('gitIde.loading', 'Loading...')}</p>
        ) : preview && preview.commits.length > 0 ? (
          preview.commits.map((commit) => (
            <button
              key={commit.id}
              type="button"
              data-git-push-commit={commit.id}
              aria-pressed={selectedCommitId === commit.id}
              onClick={() => onSelectCommit(commit.id)}
              className={
                selectedCommitId === commit.id
                  ? 'flex w-full min-w-0 items-start gap-2 rounded-sm bg-accent px-2 py-1.5 text-left text-xs outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring'
                  : 'flex w-full min-w-0 items-start gap-2 rounded-sm px-2 py-1.5 text-left text-xs outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring'
              }
            >
              <GitCommitHorizontal
                className="mt-0.5 size-3.5 shrink-0 text-muted-foreground"
                aria-hidden
              />
              <span className="min-w-0 flex-1">
                <span className="block truncate">{commit.subject}</span>
                <span className="mt-0.5 block truncate text-2xs text-muted-foreground">
                  {commit.shortId} · {commit.author}
                </span>
              </span>
            </button>
          ))
        ) : (
          <p className="p-2 text-xs text-muted-foreground">
            {t('gitIde.push.nothingToPush', 'No commits to push to this target')}
          </p>
        )}
      </div>
    </div>
  )
}
