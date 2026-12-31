import path from 'node:path'
import { createInterface } from 'node:readline'
import { spawnProcess } from '@orca/process-host'
import type {
  JavaRunConfig,
  JavaControl,
  JavaRunSession,
  JavaSpecialBinding
} from '../../shared/java-navigation/java-run'
import { resolveJdkInstallation } from './jdtls-environment'
import type { DebugRequests } from './java-debug-protocol'
import type { DebugSources } from './java-debug-sources'

export async function helperJdk(jdk: { major: number; executable: string }) {
  const tools =
    jdk.major >= 11
      ? jdk
      : await resolveJdkInstallation(17, {
          allowNewer: true,
          envVariables: ['ORCA_JAVA17_HOME', 'ORCA_JAVA_HOME_21']
        })
  if (!tools) {
    throw new Error('调试助手需要 JDK 11+，请配置 ORCA_JAVA17_HOME')
  }
  return tools.executable
}
export function startHost(
  program: string,
  helper: string,
  launch: JavaRunConfig,
  callbacks: {
    start: (port: number) => void
    set: (patch: Partial<JavaRunSession>) => void
    append: (chunk: string) => void
    fail: (e: unknown) => void
    close: () => void
    rpc: DebugRequests
    sources: DebugSources
  }
) {
  const { start, set, append, fail, close, rpc, sources } = callbacks
  const args = ['--add-modules', 'jdk.jdi,jdk.compiler', helper]
  if (launch.kind === 'attach') {
    const host = launch.host?.trim()
    const port = launch.port
    if (
      !host ||
      host.length > 253 ||
      !/^[\w.:-]+$/.test(host) ||
      !port ||
      !Number.isInteger(port) ||
      port < 1 ||
      port > 65535
    ) {
      throw new Error('请检查远程 JVM 地址和端口')
    }
    args.push(host, String(port))
    append(`JDWP · ${host}:${port}\n`)
  }
  const child = spawnProcess({
    program,
    args,
    cwd: path.dirname(helper),
    env: process.env,
    stdio: 'pipe',
    detached: process.platform !== 'win32',
    timeoutMs: null
  })
  child.once('error', fail)
  child.stdin.on('error', fail)
  child.stderr.setEncoding('utf8').on('data', append)
  child.once('close', close)
  const bound = new Set<string>()
  const specials = new Map<string, JavaSpecialBinding>()
  let sequence = 0
  createInterface({ input: child.stdout }).on('line', (line) => {
    try {
      const parts = line.split(' ')
      if (parts[0] === 'binding') {
        bound.clear()
        set({ bound: [] })
      } else if (parts[0] === 'bound') {
        bound.add(
          Buffer.from(parts[1], 'base64')
            .toString('utf8')
            .replace(/\$[^:]+:/, ':')
        )
        set({ bound: [...bound] })
      } else if (parts[0] === 'special-reset') {
        specials.clear()
        set({ specials: [] })
      } else if (parts[0] === 'special') {
        const id = parts[1] ? Buffer.from(parts[1], 'base64').toString('utf8') : ''
        const status = parts[2]
        const detail = parts[3] ? Buffer.from(parts[3], 'base64').toString('utf8') : ''
        if (
          id &&
          ['pending', 'bound', 'unsupported'].includes(status) &&
          id.length <= 512 &&
          detail.length <= 2048
        ) {
          specials.set(id, {
            id,
            status: status as JavaSpecialBinding['status'],
            ...(detail ? { detail } : {})
          })
          set({ specials: [...specials.values()] })
        }
      } else if (parts[0] === 'result') {
        rpc.receive(parts)
      } else if (parts[0] === 'port' && Number(parts[1]) > 0) {
        start(Number(parts[1]))
      } else if (parts[0] === 'running') {
        sequence++
        set({
          status: 'running',
          frames: [],
          frame: 0,
          variables: [],
          thread: undefined,
          pauseId: undefined,
          targets: [],
          reason: undefined,
          threads: [],
          hit: undefined
        })
      } else if (parts[0] === 'paused') {
        const seq = ++sequence
        void sources
          .snapshot(parts)
          .then((snapshot) => {
            if (seq === sequence) {
              set(snapshot)
            }
          })
          .catch(fail)
      } else if (['error', 'log'].includes(parts[0])) {
        append(`\n[Debug] ${parts[0]} ${Buffer.from(parts[1], 'base64').toString('utf8')}\n`)
      }
    } catch (e) {
      fail(e)
    }
  })
  return child
}
export function controlLine(cmd: JavaControl, state: JavaRunSession): string | undefined {
  if (cmd.action === 'thread' && Number.isInteger(cmd.frame) && state.threads?.[cmd.frame ?? -1]) {
    return `thread ${cmd.frame}`
  } else if (cmd.action === 'smart' && Number.isInteger(cmd.frame)) {
    const target = state.targets?.[cmd.frame ?? -1]
    if (target) {
      return `smart ${Buffer.from(target).toString('base64')}`
    }
  } else if (
    cmd.action === 'frame' &&
    Number.isInteger(cmd.frame) &&
    state.frames[cmd.frame ?? -1]
  ) {
    return `frame ${cmd.frame}`
  } else if (['pause', 'continue', 'stepInto', 'stepOver', 'stepOut'].includes(cmd.action)) {
    return cmd.action
  }
  return undefined
}
