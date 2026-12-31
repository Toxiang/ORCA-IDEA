import { ReadAccess, WriteAccess } from '@/assets/idea-actions/java'
import { FileTypeIcon } from '@/components/icons/FileTypeIcon'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import type { JavaClickNavigationCandidate } from '@/lib/editor/navigation/java-click-navigation-store'
import {
  buildJavaNavigationPreview,
  splitJavaNavigationPath
} from '@/lib/editor/navigation/java-navigation-preview'
import { JavaUsageCode } from './JavaUsagesCode'
import type { JavaUsageAccess } from './JavaUsagesModel'

export function JavaUsagesRow({
  candidate,
  originalIndex,
  symbolName,
  worktreePath,
  directoryHint,
  access,
  selected,
  onJump
}: {
  candidate: JavaClickNavigationCandidate
  originalIndex: number
  symbolName: string
  worktreePath?: string
  directoryHint?: string
  access: JavaUsageAccess
  selected: boolean
  onJump: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const previewStatus = candidate.previewStatus ?? 'loaded'
  const preview = buildJavaNavigationPreview(
    candidate.lineText,
    candidate,
    candidate.springLabel ? '' : symbolName
  )
  const fileName = splitJavaNavigationPath(candidate.relativePath, worktreePath).fileName
  const previewTitle =
    previewStatus === 'unavailable'
      ? `${candidate.relativePath}:${candidate.line}`
      : `${candidate.relativePath}:${candidate.line} · ${preview.fullText}`
  const accessLabel =
    access === 'write'
      ? t('components.javaNavigation.usagesPopup.access.write', 'Write')
      : t('components.javaNavigation.usagesPopup.access.read', 'Read')
  const accessIcon =
    access === 'write' ? (
      <WriteAccess
        className="size-3.5 shrink-0"
        data-testid="java-usage-access-icon"
        data-access-icon="write"
        aria-hidden
      />
    ) : (
      <ReadAccess
        className="size-3.5 shrink-0"
        data-testid="java-usage-access-icon"
        data-access-icon="read"
        aria-hidden
      />
    )
  return (
    <button
      type="button"
      role="option"
      aria-selected={selected}
      tabIndex={-1}
      title={previewTitle}
      data-testid="java-click-navigation-option"
      data-java-click-candidate={originalIndex}
      data-result-kind="usage"
      data-preview-state={previewStatus}
      data-java-click-path={candidate.relativePath}
      data-java-click-line={candidate.line}
      data-java-click-range={`${candidate.line}:${candidate.column}:${candidate.endLine}:${candidate.endColumn}`}
      data-java-usage-access={access}
      data-selected={selected || undefined}
      className={cn(
        'grid w-full min-w-0 grid-cols-[minmax(0,min(11rem,38%))_2.5rem_1.25rem_minmax(0,1fr)] items-center gap-x-2 rounded-md px-2 py-1.5 text-left text-xs outline-none transition-colors focus-visible:ring-1 focus-visible:ring-ring @max-[520px]:grid-cols-[minmax(0,min(8.5rem,42%))_2rem_1rem_minmax(0,1fr)] @max-[520px]:gap-x-1.5',
        selected ? 'bg-accent text-accent-foreground' : 'text-foreground hover:bg-accent/50'
      )}
      onPointerDown={(event) => event.preventDefault()}
      onClick={onJump}
      onDoubleClick={onJump}
    >
      <span className="flex min-w-0 items-center gap-1.5" data-testid="java-click-navigation-path">
        <FileTypeIcon filePath={candidate.relativePath} className="size-3.5 shrink-0" />
        <span className="flex min-w-0 items-center gap-1">
          <span
            className="min-w-0 truncate font-medium text-foreground"
            title={candidate.relativePath}
            data-testid="java-click-navigation-file"
          >
            {fileName}
          </span>
          {directoryHint ? (
            <span
              className="min-w-0 flex-1 truncate text-muted-foreground @max-[520px]:hidden"
              title={candidate.relativePath}
              data-testid="java-click-navigation-directory"
            >
              {directoryHint}
            </span>
          ) : null}
        </span>
      </span>
      <span
        className="overflow-hidden text-right tabular-nums text-muted-foreground"
        title={`${candidate.relativePath}:${candidate.line}`}
        data-testid="java-click-navigation-line"
        data-line={candidate.line}
      >
        {candidate.line}
      </span>
      <span
        className="flex items-center justify-center"
        role="img"
        aria-label={accessLabel}
        title={accessLabel}
        data-testid="java-usage-access"
        data-access={access}
      >
        {accessIcon}
      </span>
      <span
        className="min-w-0 overflow-hidden"
        title={previewTitle}
        data-testid="java-navigation-preview"
        data-match-range={`${candidate.line}:${candidate.column}:${candidate.endLine}:${candidate.endColumn}`}
      >
        <JavaUsageCode candidate={candidate} symbolName={symbolName} />
      </span>
    </button>
  )
}
