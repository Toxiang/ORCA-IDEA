import { useEffect } from 'react'
import { installWindowVisibilityInterval } from '@/lib/window-activity/window-visibility-interval'
import type { JavaRunView } from '../../../../shared/java-navigation/java-run'

/** Polls covered source timestamps while the coverage results are visible, marking changed runs stale. */
export function useJavaCoverageFreshness(run: JavaRunView): void {
  const coverage = run.session?.coverage
  const sessionId = run.session?.id
  const checkCoverage = run.checkCoverage
  useEffect(() => {
    if (!coverage || coverage.stale) {
      return
    }
    return installWindowVisibilityInterval({
      run: () => void checkCoverage(),
      intervalMs: 1500,
      slowWhileUnfocused: true
    })
  }, [checkCoverage, coverage, sessionId])
}
