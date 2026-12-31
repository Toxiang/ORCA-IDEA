import { useCallback, useState } from 'react'

export type JavaTaskTraySnapshot = {
  buildId?: string
  runId?: string
  hasRunPane: boolean
  debug: boolean
}

type JavaTaskPane = 'build' | 'run'
type JavaTaskTray = {
  buildId?: string
  runId?: string
  selected: JavaTaskPane | null
  ratio: number
}

const INITIAL_TRAY: JavaTaskTray = { selected: null, ratio: 0.68 }
const NO_TASKS: JavaTaskTraySnapshot = { hasRunPane: false, debug: false }
const rememberedTrays = new Map<string, JavaTaskTray>()

export function useJavaTaskTray(worktreeId: string, enabled: boolean) {
  const [received, setReceived] = useState<{
    workspace: string
    tasks: JavaTaskTraySnapshot
    tray: JavaTaskTray
  }>()
  const tasks = enabled && received?.workspace === worktreeId ? received.tasks : NO_TASKS
  const memory = received?.workspace === worktreeId ? received.tray : INITIAL_TRAY
  const visible =
    (memory.selected === 'build' && tasks.buildId) ||
    (memory.selected === 'run' && tasks.hasRunPane)
      ? memory.selected
      : null

  const onSnapshot = useCallback(
    (next: JavaTaskTraySnapshot) => {
      const previous = rememberedTrays.get(worktreeId) ?? INITIAL_TRAY
      const selected =
        next.runId && next.runId !== previous.runId
          ? 'run'
          : next.buildId && next.buildId !== previous.buildId
            ? 'build'
            : previous.selected
      const tray: JavaTaskTray = {
        ...previous,
        selected,
        buildId: next.buildId ?? previous.buildId,
        runId: next.runId ?? previous.runId
      }
      rememberedTrays.set(worktreeId, tray)
      setReceived({ workspace: worktreeId, tasks: next, tray })
    },
    [worktreeId]
  )

  function update(patch: Partial<Pick<JavaTaskTray, 'selected' | 'ratio'>>): void {
    const tray = { ...memory, ...patch }
    rememberedTrays.set(worktreeId, tray)
    setReceived({ workspace: worktreeId, tasks, tray })
  }

  return { ...tasks, visible, ratio: memory.ratio, onSnapshot, update }
}
