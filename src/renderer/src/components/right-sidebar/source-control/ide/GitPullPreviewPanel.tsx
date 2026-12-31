import { useTranslate } from '@/i18n/use-translate'
import type { GitPullPreview } from '../../../../../../shared/git/ide-sync/git-ide-sync-types'

export function GitPullPreviewPanel({
  loading,
  preview
}: {
  loading: boolean
  preview: GitPullPreview | null
}) {
  const t = useTranslate()
  return (
    <div className="rounded-md border border-border p-3 text-xs">
      {loading ? (
        <p className="text-muted-foreground">{t('gitIde.loading', 'Loading…')}</p>
      ) : preview ? (
        <div className="space-y-1.5">
          <div className="font-medium" data-testid="git-pull-preview-direction">
            {t('gitIde.pull.direction', 'Pull {{source}} into {{branch}}', {
              source: `${preview.remote}/${preview.sourceBranch}`,
              branch: preview.branch
            })}
          </div>
          <div className="text-muted-foreground" data-testid="git-pull-cache-note">
            {t(
              'gitIde.previewBasis',
              'Preview is based on locally cached remote-tracking refs. Fetch to refresh.'
            )}
          </div>
          <div
            className="truncate font-mono text-2xs text-muted-foreground"
            title={preview.fetchUrl}
            data-testid="git-pull-fetch-url"
          >
            {t('gitIde.pull.fetchUrl', 'Fetch URL: {{url}}', { url: preview.fetchUrl })}
          </div>
          <div className="text-muted-foreground">
            {t('gitIde.pull.aheadBehind', 'Ahead {{ahead}} · Behind {{behind}}', {
              ahead: preview.ahead ?? t('gitIde.unknown', 'unknown'),
              behind: preview.behind ?? t('gitIde.unknown', 'unknown')
            })}
          </div>
          <div className="text-muted-foreground">
            {t('gitIde.lastFetched', 'Last fetched: {{time}}', {
              time: preview.lastFetchedAt
                ? new Date(preview.lastFetchedAt).toLocaleString()
                : t('gitIde.unknown', 'unknown')
            })}
          </div>
          {preview.operation ? (
            <div className="text-destructive">
              {t('gitIde.operationInProgress', 'Operation in progress: {{operation}}', {
                operation: preview.operation
              })}
            </div>
          ) : null}
          {!preview.canPull && preview.reason ? (
            <div className="text-destructive">{preview.reason}</div>
          ) : null}
          {preview.localChanges.length > 0 ? (
            <div className="text-destructive" data-testid="git-pull-local-changes">
              {t('gitIde.pull.localChanges', 'Local changes ({{count}}): {{paths}}', {
                count: preview.localChanges.length,
                paths: preview.localChanges
                  .slice(0, 4)
                  .map((entry) => entry.path)
                  .join(', ')
              })}
            </div>
          ) : null}
        </div>
      ) : (
        <p className="text-muted-foreground">
          {t('gitIde.pull.noPreview', 'Choose a remote and source branch')}
        </p>
      )}
    </div>
  )
}
