import { useTranslate } from '@/i18n/use-translate'

export function EmptyFileExplorer({
  leadingAction
}: {
  leadingAction?: React.ReactNode
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {leadingAction && <div className="flex h-9 shrink-0 items-center px-2">{leadingAction}</div>}
      <div className="grid flex-1 place-items-center px-4 text-center text-2xs text-muted-foreground">
        {t(
          'auto.components.right.sidebar.FileExplorer.79b1537dd3',
          'Select a workspace to browse files'
        )}
      </div>
    </div>
  )
}
