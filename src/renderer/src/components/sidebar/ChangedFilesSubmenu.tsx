import { GitCommitHorizontal, FileDiff } from 'lucide-react'
import {
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubTrigger,
  DropdownMenuSubContent
} from '@/components/ui/dropdown-menu'
import type { SourceControlPanelModel } from '@/components/right-sidebar/source-control/panel/use-panel-model'
import { useTranslate } from '@/i18n/use-translate'

export function ChangedFilesSubmenu({
  model,
  commit
}: {
  model: SourceControlPanelModel
  commit: () => void
}) {
  const t = useTranslate()
  if (!model.entries.length) {
    return null
  }
  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger>
        <FileDiff />
        {t('components.workspaceGit.files', 'Changed files')}
      </DropdownMenuSubTrigger>
      <DropdownMenuSubContent className="max-h-80 max-w-80 overflow-auto">
        {model.entries.slice(0, 25).map((entry) => (
          <DropdownMenuItem
            key={`${entry.area}:${entry.path}`}
            onSelect={() => model.handleOpenDiff(entry)}
          >
            <span className="truncate" title={entry.path}>
              {entry.path}
            </span>
            {entry.area === 'staged' && <GitCommitHorizontal className="text-status-success" />}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={commit}>
          {t('components.workspaceGit.all', 'Show all changes')}
        </DropdownMenuItem>
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  )
}
