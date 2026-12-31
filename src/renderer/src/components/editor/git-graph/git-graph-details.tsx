import type { ReactNode } from 'react'
import { Copy } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { formatGitHistoryTimestamp } from '@/components/right-sidebar/source-control/sync/git-history-format'
import type { useGitHistoryCommitActions } from '@/components/right-sidebar/source-control/sync/use-git-history-commit-actions'
import type { GitHistoryItem } from '../../../../../shared/git/history/git-history-types'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import { GitGraphIconButton } from './git-graph-icon-button'

export function GitGraphDetails({
  item,
  commitActions,
  actions,
  onParent
}: {
  item: GitHistoryItem
  commitActions?: ReactNode
  actions: ReturnType<typeof useGitHistoryCommitActions>
  onParent: (id: string) => void
}) {
  const t = useTranslate()
  const intlLocale = useIntlLocale()
  const body = item.message.startsWith(item.subject)
    ? item.message.slice(item.subject.length).trim()
    : item.message
  return (
    <div className="space-y-2.5 p-3">
      <h2 className="break-words text-sm font-semibold">{item.subject}</h2>
      {commitActions}
      {body && <p className="whitespace-pre-wrap break-words text-xs">{body}</p>}
      <div className="space-y-0.5 text-xs text-muted-foreground">
        <div className="break-words">
          {item.author}
          {item.authorEmail ? ` <${item.authorEmail}>` : ''}
        </div>
        <div>{formatGitHistoryTimestamp(item.timestamp, intlLocale)}</div>
      </div>
      <div className="flex min-w-0 items-center gap-1">
        <span className="break-all font-mono text-2xs text-muted-foreground">{item.id}</span>
        <GitGraphIconButton
          icon={Copy}
          label={t('gitGraph.copyHash', 'Copy commit hash')}
          onClick={() => actions.handleCommitAction('copy-hash', item)}
        />
      </div>
      {!!item.parentIds.length && (
        <div className="flex flex-wrap items-center gap-1 text-xs">
          <span className="text-muted-foreground">{t('gitGraph.parents', 'Parents')}</span>
          {item.parentIds.map((id) => (
            <Button key={id} variant="ghost" size="xs" onClick={() => onParent(id)}>
              <span className="font-mono text-2xs">{id.slice(0, 7)}</span>
            </Button>
          ))}
        </div>
      )}
    </div>
  )
}
