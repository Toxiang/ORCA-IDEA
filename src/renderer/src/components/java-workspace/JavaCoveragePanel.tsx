import { useState } from 'react'
import { AlertTriangle, CheckCircle2, CircleX } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/class-names'
import { useTranslate } from '@/i18n/use-translate'
import type {
  JavaCoverageFile,
  JavaCoverageLine,
  JavaCoverageNotice,
  JavaRunSession,
  JavaRunView
} from '../../../../shared/java-navigation/java-run'
import {
  formatJavaCoverage,
  javaCoverageFileNeedsAttention,
  javaCoverageLineState
} from '@/lib/java-workspace/java-coverage-model'

function noticeTitleKey(notice: JavaCoverageNotice): { key: string; fallback: string } {
  switch (notice) {
    case 'tool-missing':
      return { key: 'javaRun.coverage.toolMissingTitle', fallback: 'JaCoCo is unavailable' }
    case 'report-missing':
      return {
        key: 'javaRun.coverage.reportMissingTitle',
        fallback: 'Coverage report was not generated'
      }
    case 'parse-failed':
      return {
        key: 'javaRun.coverage.parseFailedTitle',
        fallback: 'Coverage report could not be read'
      }
    case 'tests-failed':
      return { key: 'javaRun.coverage.testsFailedTitle', fallback: 'Tests failed' }
    case 'no-tests':
      return { key: 'javaRun.coverage.noTestsTitle', fallback: 'No tests ran' }
    case 'unavailable':
      return { key: 'javaRun.coverage.unavailableTitle', fallback: 'Coverage run failed' }
  }
}

function noticeBodyKey(notice: JavaCoverageNotice): { key: string; fallback: string } {
  switch (notice) {
    case 'tool-missing':
      return {
        key: 'javaRun.coverage.toolMissingBody',
        fallback:
          'Tests ran without coverage. Install or enable JaCoCo for Maven, then rerun with coverage.'
      }
    case 'report-missing':
      return {
        key: 'javaRun.coverage.reportMissingBody',
        fallback:
          'Maven finished without a JaCoCo XML report. Check test output and Surefire/JaCoCo configuration.'
      }
    case 'parse-failed':
      return {
        key: 'javaRun.coverage.parseFailedBody',
        fallback: 'The JaCoCo XML report is invalid or too large. Rerun tests with coverage.'
      }
    case 'tests-failed':
      return {
        key: 'javaRun.coverage.testsFailedBody',
        fallback: 'Coverage may be incomplete because some tests failed.'
      }
    case 'no-tests':
      return {
        key: 'javaRun.coverage.noTestsBody',
        fallback: 'No matching tests ran, so no coverage data was collected.'
      }
    case 'unavailable':
      return {
        key: 'javaRun.coverage.unavailableBody',
        fallback: 'Coverage could not be collected. Check the test output and rerun.'
      }
  }
}

export function JavaCoverageNoticeBanner({
  session
}: {
  session: JavaRunSession | null
}): React.JSX.Element | null {
  const t = useTranslate()
  const notice = session?.coverageNotice
  if (!notice) {
    return null
  }
  const title = noticeTitleKey(notice)
  const body = noticeBodyKey(notice)
  return (
    <div
      role="alert"
      data-java-coverage-notice={notice}
      className="flex shrink-0 items-start gap-2 border-b border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs"
    >
      <AlertTriangle aria-hidden className="mt-0.5 size-3.5 shrink-0 text-amber-600" />
      <div className="min-w-0">
        <p className="font-medium">{t(title.key, title.fallback)}</p>
        <p className="text-muted-foreground">{t(body.key, body.fallback)}</p>
        {session.coverageDetail && (
          <code className="mt-1 block max-h-16 overflow-auto break-all text-2xs text-muted-foreground">
            {session.coverageDetail}
          </code>
        )}
      </div>
    </div>
  )
}

function stateLabel(
  state: ReturnType<typeof javaCoverageLineState>,
  t: ReturnType<typeof useTranslate>
): string {
  switch (state) {
    case 'covered':
      return t('javaRun.coverage.covered', 'Covered')
    case 'partial':
      return t('javaRun.coverage.partial', 'Partially covered')
    case 'uncovered':
      return t('javaRun.coverage.uncovered', 'Not covered')
  }
}

function JavaCoverageLineRow({
  file,
  line,
  run
}: {
  file: JavaCoverageFile
  line: JavaCoverageLine
  run: JavaRunView
}): React.JSX.Element {
  const t = useTranslate()
  const state = javaCoverageLineState(line)
  const title =
    line.branchesTotal > 0
      ? t(
          'javaRun.coverage.lineTooltipBranches',
          '{{status}} · {{count}} covered instructions · {{covered}}/{{total}} branches covered',
          {
            status: stateLabel(state, t),
            count: line.coveredInstructions,
            covered: line.branchesCovered,
            total: line.branchesTotal
          }
        )
      : t('javaRun.coverage.lineTooltip', '{{status}} · {{count}} covered instructions', {
          status: stateLabel(state, t),
          count: line.coveredInstructions
        })
  return (
    <button
      type="button"
      data-java-coverage-line={line.line}
      data-state={state}
      aria-label={t('javaRun.coverage.goToLine', 'Go to {{file}}:{{line}}', {
        file: file.relativePath,
        line: line.line
      })}
      title={title}
      onClick={() => {
        void run
          .reveal(file.relativePath, line.line)
          .catch((error) => toast.error(error instanceof Error ? error.message : String(error)))
      }}
      className={cn(
        'flex w-full min-w-0 items-center gap-2 border-l-2 px-2 py-0.5 text-left text-xs transition-colors',
        state === 'covered' &&
          'border-transparent hover:bg-emerald-500/10 focus-visible:bg-emerald-500/10',
        state === 'partial' && 'border-amber-500/50 bg-amber-500/[0.06] hover:bg-amber-500/15',
        state === 'uncovered' &&
          'border-destructive/60 bg-destructive/[0.06] hover:bg-destructive/15'
      )}
    >
      <span className="w-10 shrink-0 text-right font-mono text-muted-foreground">{line.line}</span>
      {state === 'covered' ? (
        <CheckCircle2 aria-hidden className="size-3 shrink-0 text-emerald-600" />
      ) : state === 'partial' ? (
        <AlertTriangle aria-hidden className="size-3 shrink-0 text-amber-600" />
      ) : (
        <CircleX aria-hidden className="size-3 shrink-0 text-destructive" />
      )}
      <span
        className={cn(
          'min-w-0 flex-1 truncate',
          state === 'partial' && 'text-amber-700 dark:text-amber-300',
          state === 'uncovered' && 'text-destructive'
        )}
      >
        {stateLabel(state, t)}
      </span>
      {line.branchesTotal > 0 && (
        <span className="shrink-0 font-mono text-muted-foreground">
          {t('javaRun.coverage.branchCount', '{{covered}}/{{total}} branches', {
            covered: line.branchesCovered,
            total: line.branchesTotal
          })}
        </span>
      )}
      <span className="shrink-0 text-right font-mono text-muted-foreground">
        {t('javaRun.coverage.coveredInstructions', '{{count}} covered instructions', {
          count: line.coveredInstructions
        })}
      </span>
    </button>
  )
}

function JavaCoverageFileBlock({
  file,
  run
}: {
  file: JavaCoverageFile
  run: JavaRunView
}): React.JSX.Element {
  const t = useTranslate()
  const [open, setOpen] = useState(() => javaCoverageFileNeedsAttention(file))
  return (
    <details
      open={open}
      onToggle={(event) => setOpen(event.currentTarget.open)}
      data-java-coverage-file={file.relativePath}
      className="rounded border border-border/70"
    >
      <summary className="flex cursor-pointer flex-wrap items-center gap-x-2 gap-y-0.5 px-2 py-1 font-mono text-xs">
        <span className="min-w-0 flex-1 truncate" title={file.relativePath}>
          {file.relativePath}
        </span>
        <span className="text-muted-foreground">
          {t('javaRun.coverage.linesSummary', 'Lines {{coverage}}', {
            coverage: formatJavaCoverage(file.linesCovered, file.linesTotal)
          })}
        </span>
        {file.branchesTotal > 0 && (
          <span className="text-muted-foreground">
            {t('javaRun.coverage.branchesSummary', 'Branches {{coverage}}', {
              coverage: formatJavaCoverage(file.branchesCovered, file.branchesTotal)
            })}
          </span>
        )}
      </summary>
      <div className="border-t border-border/70 py-0.5">
        {file.lines.map((line) => (
          <JavaCoverageLineRow key={line.line} file={file} line={line} run={run} />
        ))}
      </div>
    </details>
  )
}

export function JavaCoveragePanel({
  run,
  session
}: {
  run: JavaRunView
  session: JavaRunSession | null
}): React.JSX.Element {
  const t = useTranslate()
  const coverage = session?.coverage
  if (!coverage) {
    return (
      <div
        data-java-coverage-empty=""
        className="scrollbar-sleek h-full overflow-auto p-3 text-xs text-muted-foreground"
      >
        <p className="font-medium text-foreground">
          {t('javaRun.coverage.emptyTitle', 'No coverage data')}
        </p>
        <p className="mt-1">
          {t(
            'javaRun.coverage.emptyBody',
            'Enable “Collect coverage (JaCoCo)” in the JUnit run configuration and run the tests.'
          )}
        </p>
      </div>
    )
  }
  const staleFiles = coverage.stale
    ? [...(coverage.staleFiles ?? []), ...(coverage.missingFiles ?? [])]
    : []
  return (
    <div data-java-coverage-panel="" className="scrollbar-sleek h-full overflow-auto p-2 text-xs">
      {coverage.stale && (
        <div
          role="alert"
          data-java-coverage-stale=""
          className="mb-2 flex items-start gap-2 rounded border border-amber-500/35 bg-amber-500/10 px-2 py-1.5"
        >
          <AlertTriangle aria-hidden className="mt-0.5 size-3.5 shrink-0 text-amber-600" />
          <div className="min-w-0">
            <p className="font-medium">
              {t(
                'javaRun.coverage.stale',
                'Coverage is stale — source files changed after this run. Rerun with coverage to refresh.'
              )}
            </p>
            {staleFiles.length > 0 && (
              <p className="mt-0.5 break-all font-mono text-2xs text-muted-foreground">
                {staleFiles.slice(0, 5).join(', ')}
                {staleFiles.length > 5 ? ` +${staleFiles.length - 5}` : ''}
              </p>
            )}
          </div>
        </div>
      )}
      <div className="mb-2 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-muted-foreground">
        <span className="font-medium text-foreground">{coverage.runner}</span>
        <span>
          {t('javaRun.coverage.linesSummary', 'Lines {{coverage}}', {
            coverage: formatJavaCoverage(coverage.totals.linesCovered, coverage.totals.linesTotal)
          })}
        </span>
        {coverage.totals.branchesTotal > 0 && (
          <span>
            {t('javaRun.coverage.branchesSummary', 'Branches {{coverage}}', {
              coverage: formatJavaCoverage(
                coverage.totals.branchesCovered,
                coverage.totals.branchesTotal
              )
            })}
          </span>
        )}
        {coverage.stale && (
          <span className="text-amber-700 dark:text-amber-300">
            {t('javaRun.coverage.staleBadge', 'Stale')}
          </span>
        )}
      </div>
      {coverage.unmappedFiles ? (
        <p className="mb-2 text-muted-foreground">
          {t(
            'javaRun.coverage.unmapped',
            '{{count}} source files were not found in this workspace.',
            {
              count: coverage.unmappedFiles
            }
          )}
        </p>
      ) : null}
      <div className="grid gap-1.5">
        {coverage.files.map((file) => (
          <JavaCoverageFileBlock
            key={`${coverage.generatedAt}:${file.relativePath}`}
            file={file}
            run={run}
          />
        ))}
      </div>
    </div>
  )
}
