import type {
  JavaRunApi,
  JavaRunSession,
  JavaRunView
} from '../../../../shared/java-navigation/java-run'

/** Coverage commands kept out of the main run hook so both modules stay within the line budget. */
export function createJavaCoverageActions({
  read,
  set,
  api,
  worktreeId,
  projectRoot
}: {
  read: () => JavaRunView
  set: (patch: Partial<JavaRunView>) => void
  api: JavaRunApi | undefined
  worktreeId: string
  projectRoot: string
}): Pick<JavaRunView, 'checkCoverage' | 'invalidateCoverage'> {
  let coverageCheckPending = false

  async function checkCoverage(): Promise<void> {
    const view = read()
    const session = view.session
    const profileKey =
      Object.keys(view.sessions).find((key) => view.sessions[key]?.id === session?.id) ??
      view.activeKey
    const current = view.sessions[profileKey] ?? session
    const coverage = current?.coverage
    if (
      !api?.coverageCheck ||
      !current ||
      !coverage ||
      coverage.stale ||
      coverage.files.length === 0 ||
      coverageCheckPending
    ) {
      return
    }
    coverageCheckPending = true
    try {
      const result = await api.coverageCheck({
        worktreeId,
        projectRoot,
        executionHostId: 'local',
        id: current.id,
        files: coverage.files.map((file) => ({
          relativePath: file.relativePath,
          mtimeMs: file.sourceMtimeMs,
          size: file.sourceSize
        }))
      })
      if (!result.stale) {
        return
      }
      const latest = read()
      const latestSession = latest.sessions[profileKey]
      if (
        !latestSession ||
        latestSession.id !== current.id ||
        latestSession.coverage !== coverage
      ) {
        return
      }
      const next: JavaRunSession = {
        ...latestSession,
        coverage: {
          ...coverage,
          stale: true,
          staleFiles: result.changed,
          missingFiles: result.missing
        }
      }
      set({
        sessions: { ...latest.sessions, [profileKey]: next },
        ...(latest.activeKey === profileKey ? { session: next } : {})
      })
    } catch {
      // Stale checks are advisory; a host that refuses stats leaves coverage visible.
    } finally {
      coverageCheckPending = false
    }
  }

  function invalidateCoverage(relativePath?: string): void {
    const view = read()
    const session = view.session
    const coverage = session?.coverage
    if (!session || !coverage || coverage.stale) {
      return
    }
    const normalized = relativePath?.replaceAll('\\', '/')
    if (
      normalized &&
      !coverage.files.some((file) => file.relativePath.replaceAll('\\', '/') === normalized)
    ) {
      return
    }
    const profileKey =
      Object.keys(view.sessions).find((key) => view.sessions[key]?.id === session.id) ??
      view.activeKey
    const next: JavaRunSession = {
      ...session,
      coverage: {
        ...coverage,
        stale: true,
        ...(normalized ? { staleFiles: [normalized] } : {})
      }
    }
    set({
      sessions: { ...view.sessions, [profileKey]: next },
      ...(view.activeKey === profileKey ? { session: next } : {})
    })
  }

  return { checkCoverage, invalidateCoverage }
}
