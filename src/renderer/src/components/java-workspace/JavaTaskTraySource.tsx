import { JavaEditDialog } from './JavaEditDialog'
import { useLayoutEffect } from 'react'
import { useJavaRun } from '@/lib/java-workspace/use-java-run'
import { useJavaWorkspace } from '@/lib/java-workspace/use-java-workspace'
import type { JavaTaskTraySnapshot } from './use-java-task-tray'

export function JavaTaskTraySource({
  worktreeId,
  onSnapshot
}: {
  worktreeId: string
  onSnapshot: (snapshot: JavaTaskTraySnapshot) => void
}) {
  const java = useJavaWorkspace()
  const run = useJavaRun()
  const available = java.supported && java.config.mode === 'java' && java.worktreeId === worktreeId
  const buildId = available ? java.build?.id : undefined
  const runId = available ? run.session?.id : undefined
  const hasRunPane =
    available &&
    Boolean(runId || run.breakpoints.length || run.profiles.length || run.rule.mode !== 'off')
  const debug = hasRunPane && (run.session?.debug ?? true)
  useLayoutEffect(() => {
    onSnapshot({ buildId, runId, hasRunPane, debug })
  }, [buildId, runId, hasRunPane, debug, onSnapshot])
  return available ? <JavaEditDialog key={worktreeId} worktreeId={worktreeId} /> : null
}
