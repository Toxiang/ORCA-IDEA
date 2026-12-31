import type { JavaRunView, JavaTestResult } from '../../../../shared/java-navigation/java-run'
import { Button } from '@/components/ui/button'
import { toast } from 'sonner'
import { useTranslate } from '@/i18n/use-translate'
import { Bug } from 'lucide-react'
import {
  RunFailed,
  TestPassed,
  TestSkipped,
  RerunFailed,
  Rerun,
  JUnitConfiguration
} from '@/assets/idea-actions/java'

const resultIcons = { failed: RunFailed, passed: TestPassed, skipped: TestSkipped }

export function JavaTestTree({ run }: { run: JavaRunView }) {
  const t = useTranslate()
  const rows = run.session?.results ?? []
  const failures = [
    ...new Set(
      rows
        .filter((r) => r.state === 'failed')
        .map((r) => `${r.suite}#${r.name.replace(/(?:\(.*|\[\d+\])$/, '')}`)
    )
  ]
  const suites = new Map<string, JavaTestResult[]>()
  for (const row of rows) {
    const entries = suites.get(row.suite) ?? []
    entries.push(row)
    suites.set(row.suite, entries)
  }
  if (!rows.length) {
    return (
      <p className="p-2 text-xs text-muted-foreground">
        {t('javaRun.tools.emptyTest', 'No test results yet. Check Output.')}
      </p>
    )
  }
  return (
    <div className="scrollbar-sleek h-full overflow-auto p-2 text-xs">
      <div className="mb-1 text-muted-foreground">
        {t('javaRun.tools.tests', 'Tests')} {rows.length} · {t('javaRun.tools.failures', 'Failed')}{' '}
        {rows.filter((r) => r.state === 'failed').length} · {t('javaRun.tools.skipped', 'Skipped')}{' '}
        {rows.filter((r) => r.state === 'skipped').length}
        {failures.length > 0 && (
          <Button
            variant="outline"
            size="xs"
            className="ml-2"
            onClick={() =>
              void run
                .test(run.session?.pom ?? '', failures.join(','), false)
                .catch((e) => toast.error(String(e)))
            }
          >
            <RerunFailed aria-hidden />
            {t('javaRun.tools.failuresOnly', 'Rerun failed methods')}
          </Button>
        )}
      </div>
      {[...suites].map(([suite, items]) => (
        <details open key={suite}>
          <summary className="cursor-pointer py-1 font-mono font-medium">
            <JUnitConfiguration
              aria-hidden
              className="mr-1 inline-block size-3.5 align-text-bottom"
            />
            {suite} ({items.length})
          </summary>
          {items.map((item, i) => {
            const ResultIcon = resultIcons[item.state]
            const stateLabel =
              item.state === 'passed'
                ? t('javaRun.tools.passed', 'Passed')
                : item.state === 'failed'
                  ? t('javaRun.status.failed', 'Failed')
                  : t('javaRun.tools.skipped', 'Skipped')
            const method = item.name.replace(/\(.*$/, '')
            const grouped = method !== item.name || /\[\d+\]$/.test(item.name)
            const runMethod = (debug: boolean) =>
              void run
                .test(run.session?.pom ?? '', `${suite}#${method.replace(/\[\d+\]$/, '')}`, debug)
                .catch((e) => toast.error(String(e)))
            return (
              <div className="ml-3 border-l border-border pl-3" key={`${item.name}:${i}`}>
                <div className="flex flex-wrap items-center gap-2 py-0.5">
                  <span title={stateLabel} aria-label={stateLabel} role="img">
                    <ResultIcon aria-hidden className="size-3.5" />
                  </span>
                  <span className="mr-auto font-mono">{item.name}</span>
                  <Button size="xs" variant="ghost" onClick={() => runMethod(false)}>
                    <Rerun aria-hidden />
                    {grouped
                      ? t('javaRun.tools.rerunGroup', 'Rerun all parameters')
                      : t('javaRun.tools.rerun', 'Rerun')}
                  </Button>
                  <Button size="xs" variant="ghost" onClick={() => runMethod(true)}>
                    <Bug aria-hidden />
                    {grouped
                      ? t('javaRun.tools.debugGroup', 'Debug all parameters')
                      : t('javaRun.launch.debug', 'Debug')}
                  </Button>
                </div>
                {item.source && (
                  <Button
                    variant="link"
                    size="xs"
                    onClick={() => {
                      if (item.source) {
                        void run
                          .reveal(item.source.relativePath, item.source.line)
                          .catch((e) => toast.error(String(e)))
                      }
                    }}
                  >
                    {item.source.relativePath}:{item.source.line}
                  </Button>
                )}
                {item.detail && (
                  <pre className="whitespace-pre-wrap break-all text-destructive">
                    {item.detail}
                  </pre>
                )}
              </div>
            )
          })}
        </details>
      ))}
    </div>
  )
}
