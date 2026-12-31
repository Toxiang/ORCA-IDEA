import { useEffect } from 'react'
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
    let active = true
    const check = (): void => {
      if (active) {
        void checkCoverage()
      }
    }
    check()
    const timer = window.setInterval(check, 1500)
    const onFocus = (): void => check()
    const onVisibility = (): void => {
      if (document.visibilityState === 'visible') {
        check()
      }
    }
    window.addEventListener('focus', onFocus)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      active = false
      window.clearInterval(timer)
      window.removeEventListener('focus', onFocus)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [checkCoverage, coverage, sessionId])
}
