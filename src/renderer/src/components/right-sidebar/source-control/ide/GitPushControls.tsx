import { AlertTriangle, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { useTranslate } from '@/i18n/use-translate'
import type {
  GitIdeContext,
  GitPushPreview,
  GitPushTagMode
} from '../../../../../../shared/git/ide-sync/git-ide-sync-types'

const NEW_TARGET = '__new__'

export function GitPushControls({
  worktreePath,
  localBranch,
  branchNote,
  context,
  remote,
  onRemoteChange,
  creatingNew,
  targetBranch,
  onTargetSelectChange,
  onTargetInputChange,
  remoteOptions,
  remoteBranchNames,
  loading,
  preview,
  error,
  pending,
  onRepreview,
  tagMode,
  onTagModeChange,
  setUpstream,
  onSetUpstreamChange,
  effectiveForce,
  onForceChange,
  confirmForce,
  onConfirmForceChange
}: {
  worktreePath: string
  localBranch: string
  branchNote: string
  context: GitIdeContext | null
  remote: string
  onRemoteChange: (value: string) => void
  creatingNew: boolean
  targetBranch: string
  onTargetSelectChange: (value: string) => void
  onTargetInputChange: (value: string) => void
  remoteOptions: string[]
  remoteBranchNames: Set<string>
  loading: boolean
  preview: GitPushPreview | null
  error: string
  pending: boolean
  onRepreview: () => void
  tagMode: GitPushTagMode
  onTagModeChange: (value: GitPushTagMode) => void
  setUpstream: boolean
  onSetUpstreamChange: (value: boolean) => void
  effectiveForce: boolean
  onForceChange: (value: boolean) => void
  confirmForce: boolean
  onConfirmForceChange: (value: boolean) => void
}) {
  const t = useTranslate()
  return (
    <div className="shrink-0 space-y-2.5 border-b border-border p-3 text-xs md:max-h-[56%] md:overflow-y-auto md:scrollbar-sleek">
      <div className="truncate text-muted-foreground" title={worktreePath}>
        {t('gitIde.repo', 'Repository')}:{' '}
        <span className="font-mono text-foreground">{worktreePath}</span>
      </div>
      <div>
        <div className="text-muted-foreground">
          {t('gitIde.push.localBranch', 'Source local branch')}
        </div>
        <div className="mt-0.5 font-mono" data-testid="git-push-local-branch">
          {localBranch || t('gitIde.unknown', 'unknown')}
        </div>
        {branchNote ? (
          <p className="mt-1 text-muted-foreground" data-testid="git-push-other-branch">
            {branchNote}
          </p>
        ) : null}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div className="space-y-1">
          <label className="text-muted-foreground" htmlFor="git-push-remote">
            {t('gitIde.remote', 'Remote')}
          </label>
          <Select value={remote} onValueChange={onRemoteChange} disabled={!context}>
            <SelectTrigger id="git-push-remote" size="sm" data-testid="git-push-remote">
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
          <label className="text-muted-foreground" htmlFor="git-push-target">
            {t('gitIde.push.targetBranch', 'Target branch')}
          </label>
          <Select
            value={creatingNew ? NEW_TARGET : targetBranch}
            onValueChange={onTargetSelectChange}
            disabled={!remote}
          >
            <SelectTrigger id="git-push-target" size="sm" data-testid="git-push-target">
              <SelectValue placeholder={t('gitIde.push.chooseTarget', 'Choose target')} />
            </SelectTrigger>
            <SelectContent>
              {remoteOptions.map((name) => (
                <SelectItem key={name} value={name}>
                  {remoteBranchNames.has(name)
                    ? name
                    : t('gitIde.push.newBranchOption', '{{name}} (new branch)', {
                        name
                      })}
                </SelectItem>
              ))}
              <SelectItem value={NEW_TARGET}>
                {t('gitIde.push.newBranch', 'New branch...')}
              </SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>
      {creatingNew ? (
        <div className="space-y-1">
          <label className="text-muted-foreground" htmlFor="git-push-new-branch">
            {t('gitIde.push.newBranchName', 'New branch name')}
          </label>
          <Input
            id="git-push-new-branch"
            data-testid="git-push-new-branch"
            className="h-7 text-xs"
            value={targetBranch}
            onChange={(event) => onTargetInputChange(event.target.value)}
            placeholder="feature/branch"
          />
        </div>
      ) : null}
      <div className="rounded-md border border-border bg-muted/20 p-2">
        {loading ? (
          <span className="inline-flex items-center gap-1.5 text-muted-foreground">
            <Loader2 className="size-3 animate-spin" aria-hidden />
            {t('gitIde.loading', 'Loading...')}
          </span>
        ) : preview ? (
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span>
                {t('gitIde.push.commitsCount', '{{count}} commit(s) to push', {
                  count: preview.commits.length
                })}
              </span>
              <span className="text-muted-foreground">
                {preview.targetExists
                  ? t('gitIde.push.targetExists', 'Target branch exists')
                  : t('gitIde.push.targetNew', 'Will create the target branch')}
              </span>
            </div>
            <div className="text-muted-foreground" data-testid="git-push-cache-note">
              {t(
                'gitIde.previewBasis',
                'Preview is based on locally cached remote-tracking refs. Fetch to refresh.'
              )}
            </div>
            <div
              className="truncate font-mono text-2xs text-muted-foreground"
              title={preview.pushUrl}
              data-testid="git-push-remote-url"
            >
              {t('gitIde.push.pushUrl', 'Push URL: {{url}}', {
                url: preview.pushUrl
              })}
            </div>
            {preview.protectedTarget ? (
              <div
                className="flex items-start gap-1.5 text-muted-foreground"
                data-testid="git-push-protected-note"
              >
                <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                <span>
                  {preview.protectedReason ??
                    t('gitIde.push.protected', 'This branch is protected.')}
                </span>
              </div>
            ) : null}
            {!preview.canPush && preview.reason ? (
              <div className="text-destructive">{preview.reason}</div>
            ) : null}
          </div>
        ) : (
          <span className="text-muted-foreground">
            {t('gitIde.push.noPreview', 'Choose a remote and target branch')}
          </span>
        )}
      </div>
      {error ? (
        <div className="space-y-1">
          <p className="text-destructive wrap-anywhere" role="alert" data-testid="git-push-error">
            {error}
          </p>
          {!preview ? (
            <Button
              type="button"
              variant="outline"
              size="xs"
              disabled={loading || pending}
              onClick={onRepreview}
              data-testid="git-push-repreview"
            >
              {t('gitIde.push.repreview', 'Preview again')}
            </Button>
          ) : null}
        </div>
      ) : null}
      <div className="space-y-2">
        <div className="space-y-1">
          <label className="text-muted-foreground" htmlFor="git-push-tags">
            {t('gitIde.push.tags', 'Push tags')}
          </label>
          <Select
            value={tagMode}
            onValueChange={(value) => onTagModeChange(value as GitPushTagMode)}
          >
            <SelectTrigger id="git-push-tags" size="sm" data-testid="git-push-tags">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">
                {t('gitIde.push.tagsNone', 'Do not push tags (default)')}
              </SelectItem>
              <SelectItem value="branch">
                {t('gitIde.push.tagsBranch', 'Follow branch annotated tags ({{count}})', {
                  count: preview?.branchTags ?? 0
                })}
              </SelectItem>
              <SelectItem value="all">
                {t('gitIde.push.tagsAll', 'All tags ({{count}})', {
                  count: preview?.allTags ?? 0
                })}
              </SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="flex items-start gap-2">
          <Checkbox
            id="git-push-set-upstream"
            data-testid="git-push-set-upstream"
            checked={setUpstream}
            onCheckedChange={(checked) => onSetUpstreamChange(checked === true)}
          />
          <label htmlFor="git-push-set-upstream" className="leading-tight">
            {t('gitIde.push.setUpstream', 'Set upstream tracking after pushing (--set-upstream)')}
          </label>
        </div>
        <div className="flex items-start gap-2">
          <Checkbox
            id="git-push-force"
            data-testid="git-push-force"
            checked={effectiveForce}
            disabled={!preview?.forceAllowed || loading || pending}
            onCheckedChange={(checked) => onForceChange(checked === true)}
          />
          <label htmlFor="git-push-force" className="leading-tight">
            {t('gitIde.push.forceWithLease', 'Force push with lease (--force-with-lease)')}
          </label>
        </div>
        {effectiveForce ? (
          <div className="rounded-md border border-destructive/50 p-2">
            <p className="mb-1.5 text-destructive">
              {t(
                'gitIde.push.forceWarning',
                'Force pushing can replace remote history. A lease protects against unexpected remote changes.'
              )}
            </p>
            <div className="flex items-start gap-2">
              <Checkbox
                id="git-push-force-confirm"
                data-testid="git-push-force-confirm"
                checked={confirmForce}
                onCheckedChange={(checked) => onConfirmForceChange(checked === true)}
              />
              <label htmlFor="git-push-force-confirm" className="leading-tight">
                {t(
                  'gitIde.push.forceConfirm',
                  'I understand and confirm rewriting the remote branch'
                )}
              </label>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  )
}
