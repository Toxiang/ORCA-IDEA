import { Pencil, RefreshCw, Trash2 } from 'lucide-react'
import {
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator
} from '@/components/ui/context-menu'
import { useTranslate } from '@/i18n/use-translate'

export function GitGraphRemoteMenu({
  remoteName,
  onRemoteAction
}: {
  remoteName: string
  onRemoteAction: (action: 'fetch' | 'edit' | 'remove', remote: string) => void
}) {
  const t = useTranslate()
  return (
    <ContextMenuContent>
      <ContextMenuItem onSelect={() => onRemoteAction('fetch', remoteName)}>
        <RefreshCw className="size-3.5" aria-hidden />
        {t('gitIde.graph.fetchRemote', 'Fetch {{remote}}', { remote: remoteName })}
      </ContextMenuItem>
      <ContextMenuItem onSelect={() => onRemoteAction('edit', remoteName)}>
        <Pencil className="size-3.5" aria-hidden />
        {t('gitIde.remotes.edit', 'Edit remote')}…
      </ContextMenuItem>
      <ContextMenuSeparator />
      <ContextMenuItem
        className="text-destructive"
        onSelect={() => onRemoteAction('remove', remoteName)}
      >
        <Trash2 className="size-3.5" aria-hidden />
        {t('gitIde.remotes.remove', 'Remove remote')}…
      </ContextMenuItem>
    </ContextMenuContent>
  )
}
