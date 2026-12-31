import { FileTypeIcon } from '@/components/icons/FileTypeIcon'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { useTranslate } from '@/i18n/use-translate'
import {
  dismissJavaClickNavigation,
  type JavaClickNavigationMenu as JavaClickNavigationMenuState
} from '@/lib/editor/navigation/java-click-navigation-store'
import {
  focusJavaClickNavigationSourceEditor,
  selectJavaClickNavigationCandidate
} from '@/lib/editor/navigation/java-click-navigation-controller'
import {
  buildJavaNavigationPreview,
  disambiguateJavaNavigationTitles,
  splitJavaNavigationPath
} from '@/lib/editor/navigation/java-navigation-preview'
import { JavaUsagesPopup } from './JavaUsagesPopup'

/**
 * Row layout adapted from OpenIDEA src/features/code-insight/UsagesPopup.tsx
 * (commit 03407d3e0188576df77c5b1713239637aec97a4a:144-162,728-765) and
 * UsagesView.tsx:59: filename + duplicate-name directory hint, independent line column,
 * code fills remaining width, row key by path + full range. Modified for Orca: Radix
 * dropdown/theme tokens, workspace-aware hints, no OpenIDEA icon/popup/CodeMirror layer,
 * filename and line stay visible first while code and directory hint crop in small windows.
 */
const MATCH_HIGHLIGHT_CLASS =
  'rounded-[2px] bg-search-match/45 px-0.5 text-foreground dark:bg-search-match/25'

function displayUnits(text: string): number {
  let units = 0
  for (const char of text) {
    units += /[\u1100-\uffff]/.test(char) ? 2 : 1
  }
  return units
}

export function JavaClickNavigationMenu({
  menu
}: {
  menu: JavaClickNavigationMenuState
}): React.JSX.Element {
  if (menu.mode === 'usages') {
    return <JavaUsagesPopup menu={menu} />
  }
  return <JavaNavigationChoiceMenu menu={menu} />
}

function JavaNavigationChoiceMenu({
  menu
}: {
  menu: JavaClickNavigationMenuState
}): React.JSX.Element {
  const t = useTranslate()
  const anchor = menu.anchor
  const isImplementation = menu.mode === 'implementation'
  const kindLabel = isImplementation
    ? t('components.javaNavigation.panelImplementation', '实现')
    : t('components.javaNavigation.panelDefinition', '定义')
  const countLabel = isImplementation
    ? t('components.javaNavigation.panelImplementationCount', '{{count}} 个实现', {
        count: menu.candidates.length
      })
    : t('components.javaNavigation.panelDefinitionCount', '{{count}} 个结果', {
        count: menu.candidates.length
      })
  const worktreePath = menu.worktreePath ?? undefined
  const directoryHints = disambiguateJavaNavigationTitles(
    menu.candidates.map((candidate) => candidate.relativePath),
    { worktreePath }
  )
  const fileNames = menu.candidates.map(
    (candidate) => splitJavaNavigationPath(candidate.relativePath, worktreePath).fileName
  )
  const maxFileNameUnits = Math.max(1, ...fileNames.map((fileName) => displayUnits(fileName)))
  const maxDirectoryUnits = Math.max(
    0,
    ...[...new Set(directoryHints.values())].map((hint) => displayUnits(hint))
  )
  const directoryAllowance = maxDirectoryUnits > 0 ? Math.min(maxDirectoryUnits, 12) : 0
  const narrowDirectoryAllowance = maxDirectoryUnits > 0 ? Math.min(maxDirectoryUnits, 6) : 0
  const fileColumnUnits = maxFileNameUnits + (directoryAllowance > 0 ? 1 + directoryAllowance : 1)
  const narrowFileColumnUnits =
    maxFileNameUnits + (narrowDirectoryAllowance > 0 ? 1 + narrowDirectoryAllowance : 1)
  const lineColumnUnits = Math.max(3, ...menu.candidates.map((c) => String(c.line).length)) + 1
  return (
    <DropdownMenu
      open
      modal={false}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) {
          dismissJavaClickNavigation()
        }
      }}
    >
      <DropdownMenuTrigger asChild>
        <button
          aria-hidden
          tabIndex={-1}
          className="pointer-events-none fixed size-px opacity-0"
          style={{ left: anchor.left, top: anchor.bottom + 1 }}
          data-testid="java-click-navigation-anchor"
        />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        side="bottom"
        sideOffset={4}
        collisionPadding={8}
        className="w-[min(760px,calc(100vw-1rem))] min-w-[min(340px,calc(100vw-1rem))]"
        data-testid="java-click-navigation-menu"
        data-java-navigation-mode={menu.mode}
        aria-label={`${kindLabel} ${menu.symbolName}`}
        onCloseAutoFocus={(event) => event.preventDefault()}
        onKeyDown={(event) => {
          if (
            event.key === 'Enter' &&
            event.target === event.currentTarget &&
            menu.candidates.length > 0
          ) {
            event.preventDefault()
            event.stopPropagation()
            selectJavaClickNavigationCandidate(0)
          }
        }}
        onEscapeKeyDown={(event) => {
          if (!event.isComposing) {
            setTimeout(() => focusJavaClickNavigationSourceEditor(), 0)
          }
        }}
      >
        <div
          className="@container flex min-w-0 flex-col"
          style={
            {
              '--java-nav-file-col': `${fileColumnUnits + 3}ch`,
              '--java-nav-file-col-narrow': `${narrowFileColumnUnits + 3}ch`,
              '--java-nav-line-col': `${lineColumnUnits}ch`
            } as React.CSSProperties
          }
        >
          <div
            className="flex shrink-0 items-start justify-between gap-3 border-b border-border/70 px-2 pt-1 pb-1.5"
            data-testid="java-navigation-header"
          >
            <div className="min-w-0 flex-1">
              <div className="flex min-w-0 items-baseline gap-1.5">
                <span
                  className="shrink-0 text-2xs font-medium text-muted-foreground"
                  data-testid="java-navigation-kind"
                >
                  {kindLabel}
                </span>
                <span
                  className="truncate text-xs font-semibold text-foreground"
                  title={menu.symbolName}
                  data-testid="java-navigation-title"
                >
                  {menu.symbolName}
                </span>
              </div>
              <div
                className="truncate text-2xs text-muted-foreground"
                title={menu.sourceLabel}
                data-testid="java-click-navigation-source"
              >
                {menu.sourceLabel}
              </div>
            </div>
            <span
              className="shrink-0 rounded-full border border-border/70 bg-muted/50 px-1.5 py-0.5 text-2xs tabular-nums text-muted-foreground"
              data-testid="java-navigation-count"
            >
              {countLabel}
            </span>
          </div>
          <div
            className="scrollbar-sleek max-h-[min(360px,calc(var(--radix-dropdown-menu-content-available-height,70vh)-3.5rem))] overflow-y-auto"
            data-testid="java-navigation-results"
          >
            {menu.candidates.map((candidate, index) => {
              const fileName = fileNames[index]!
              const directoryHint = directoryHints.get(candidate.relativePath)
              const previewStatus = candidate.previewStatus ?? 'loaded'
              const preview = buildJavaNavigationPreview(
                candidate.lineText,
                candidate,
                candidate.springLabel ? '' : menu.symbolName
              )
              const previewTitle =
                previewStatus === 'unavailable'
                  ? `${candidate.relativePath}:${candidate.line}`
                  : `${candidate.relativePath}:${candidate.line} · ${preview.fullText}`
              return (
                <DropdownMenuItem
                  key={candidate.id}
                  data-testid="java-click-navigation-option"
                  data-java-click-candidate={index}
                  data-result-kind={isImplementation ? 'implementation' : 'definition'}
                  data-preview-state={previewStatus}
                  data-java-click-path={candidate.relativePath}
                  data-java-click-line={candidate.line}
                  data-java-click-range={`${candidate.line}:${candidate.column}:${candidate.endLine}:${candidate.endColumn}`}
                  onSelect={() => selectJavaClickNavigationCandidate(index)}
                >
                  <div className="grid w-full min-w-0 grid-cols-[var(--java-nav-file-col)_var(--java-nav-line-col)_minmax(0,1fr)] items-center gap-x-2 overflow-hidden py-0.5 text-2xs @max-[560px]:grid-cols-[var(--java-nav-file-col-narrow)_var(--java-nav-line-col)_minmax(0,1fr)]">
                    <span
                      className="flex min-w-0 items-center gap-1"
                      title={candidate.relativePath}
                      aria-label={`${candidate.relativePath}:${candidate.line}`}
                      data-testid="java-click-navigation-path"
                      data-full-path={candidate.relativePath}
                    >
                      <FileTypeIcon
                        filePath={candidate.relativePath}
                        className="size-3.5 shrink-0"
                      />
                      <span
                        className="min-w-0 truncate font-medium text-foreground"
                        title={candidate.relativePath}
                        data-testid="java-click-navigation-file"
                      >
                        {fileName}
                      </span>
                      {directoryHint ? (
                        <span
                          className="min-w-0 flex-1 truncate text-muted-foreground @max-[560px]:max-w-[8ch]"
                          title={candidate.relativePath}
                          data-testid="java-click-navigation-directory"
                        >
                          {directoryHint}
                        </span>
                      ) : null}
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
                      className="min-w-0 flex-1 truncate font-mono text-xs text-foreground"
                      title={previewTitle}
                      data-testid="java-navigation-preview"
                      data-match-range={`${candidate.line}:${candidate.column}:${candidate.endLine}:${candidate.endColumn}`}
                    >
                      {previewStatus === 'pending' ? (
                        <span
                          className="inline-block h-3 w-32 max-w-full animate-pulse rounded bg-muted align-middle motion-reduce:animate-none"
                          data-testid="java-navigation-preview-loading"
                          aria-hidden
                        />
                      ) : (
                        <span data-testid="java-click-navigation-signature">
                          {preview.prefix}
                          <mark
                            className={MATCH_HIGHLIGHT_CLASS}
                            data-testid="java-navigation-match"
                            data-match-from={`${candidate.line}:${candidate.column}`}
                            data-match-to={`${candidate.endLine}:${candidate.endColumn}`}
                          >
                            {preview.match}
                          </mark>
                          {preview.suffix}
                        </span>
                      )}
                    </span>
                  </div>
                </DropdownMenuItem>
              )
            })}
          </div>
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
