import type { JavaControl, JavaLaunch, JavaRunSession } from '../../shared/java-navigation/java-run'
import { controlLine } from './java-debug-host'
import type { DebugCommandSet } from './java-debug-protocol'

export function applyJavaDebugControl(
  cmd: JavaControl,
  deps: {
    kind: JavaLaunch['launch']['kind']
    state: JavaRunSession
    config: DebugCommandSet
    reload: (compile: boolean) => void
    stop: () => void
    write: (line: string) => void
  }
): void {
  if (cmd.action === 'reload' || cmd.action === 'applyClasses') {
    if (!deps.kind || deps.kind === 'boot' || deps.kind === 'main') {
      deps.reload(cmd.action === 'reload')
    }
    return
  }
  if (cmd.action === 'stop') {
    deps.stop()
    return
  }
  if (cmd.action === 'breakpoints') {
    for (const line of deps.config.update(
      cmd.breakpoints,
      cmd.rule,
      cmd.fieldWatchpoints,
      cmd.methodBreakpoints
    )) {
      deps.write(line)
    }
    return
  }
  const line = controlLine(cmd, deps.state)
  if (line) {
    deps.write(line)
  }
}
