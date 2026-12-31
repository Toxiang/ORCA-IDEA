import { buildJavaApplication } from './java-application'
import { helperJdk, startHost } from './java-debug-host'
import { stripVTControlCharacters } from 'node:util'
import path from 'node:path'
import type { ChildProcessWithoutNullStreams } from 'node:child_process'
import { runJUnit } from './junit-session'
import type {
  JavaControl,
  JavaLaunch,
  JavaRunSession,
  JavaDebugQuery,
  JavaDebugModifyRequest,
  JavaDebugModifyResult,
  JavaVariablePage
} from '../../shared/java-navigation/java-run'
import type { MavenTasks } from './maven-tasks'
import { projectJdk } from './maven-environment'
import { terminateProcessTree } from './jdtls-process-tree'
import { JavaHotSwap } from './java-hot-swap'
import { DebugRequests, DebugCommandSet } from './java-debug-protocol'
import { DebugSources } from './java-debug-sources'
import { modifyJavaDebugSession } from './java-debug-modify-policy'
import { applyJavaDebugControl } from './java-debug-session-control'

export class SpringBootSession {
  private state: JavaRunSession
  private app?: ChildProcessWithoutNullStreams
  private host?: ChildProcessWithoutNullStreams
  private done = false
  private timer?: NodeJS.Timeout
  private clean?: () => Promise<void>
  private config: DebugCommandSet
  private readonly sources: DebugSources
  private readonly rpc = new DebugRequests((line) => this.write(line))
  private readonly hot: JavaHotSwap

  constructor(
    readonly root: string,
    readonly req: JavaLaunch,
    private tasks: MavenTasks,
    private helper: string,
    private notify: (session: JavaRunSession) => void,
    private release: () => void
  ) {
    this.state = {
      id: req.id,
      kind: req.launch.kind,
      pom: req.launch.pom,
      debug: req.debug,
      status: 'building',
      output: '',
      frames: [],
      frame: 0,
      variables: []
    }
    this.hot = new JavaHotSwap(root, req)
    this.config = new DebugCommandSet(req)
    this.sources = new DebugSources(root, [req.launch.pom, ...req.modulePoms])
  }

  private set(patch: Partial<JavaRunSession>): void {
    if (!this.done) {
      this.state = { ...this.state, ...patch }
      this.notify(this.state)
    }
  }

  private append(text: string): void {
    if (this.done) {
      return
    }
    this.state.output = (this.state.output + stripVTControlCharacters(text)).slice(-256 * 1024)
    this.timer ??= setTimeout(() => {
      this.timer = undefined
      this.set({})
    }, 100)
  }

  private async finish(status: 'failed' | 'stopped', error?: unknown): Promise<void> {
    if (this.done) {
      return
    }
    if (error) {
      this.append(`\n${String(error)}\n`)
    }
    if (status === 'stopped') {
      this.set({ status: 'stopping' })
    }
    this.done = true
    this.rpc.close()
    clearTimeout(this.timer)
    this.tasks.cancel(this.root, this.req.id)
    await Promise.all([
      terminateProcessTree(this.app ?? null),
      terminateProcessTree(this.host ?? null)
    ])
    await this.clean?.()
    this.release()
    this.notify({ ...this.state, status, frames: [], variables: [], thread: undefined })
  }

  stop(): void {
    void this.finish('stopped')
  }

  async query(req: JavaDebugQuery): Promise<JavaVariablePage> {
    if (
      this.done ||
      this.state.status !== 'paused' ||
      !this.state.pauseId ||
      req.pauseId !== this.state.pauseId
    ) {
      throw new Error('栈帧已失效')
    }
    return this.rpc.query(req)
  }

  async modify(req: JavaDebugModifyRequest): Promise<JavaDebugModifyResult> {
    return modifyJavaDebugSession(
      {
        req: this.req,
        isDone: () => this.done,
        getState: () => this.state,
        rpc: this.rpc,
        write: (line) => this.write(line)
      },
      req
    )
  }

  private async reload(compile: boolean): Promise<void> {
    if (
      this.done ||
      !this.req.debug ||
      !['running', 'paused'].includes(this.state.status) ||
      this.state.reload?.status === 'running'
    ) {
      return
    }
    this.set({ reload: { status: 'running', message: '正在编译已保存的代码…' } })
    try {
      if (compile) {
        const build = await this.tasks.runForSession(
          this.root,
          { ...this.req, pom: this.req.launch.pom, alsoMake: true, goals: 'compile -DskipTests' },
          () => {},
          () => this.done
        )
        if (this.done) {
          return
        }
        if (build.status !== 'success') {
          this.append(`\n${build.output}`)
          throw new Error('编译失败，未热部署。请查看输出')
        }
      }
      const message = await this.hot.apply(this.rpc)
      this.set({ reload: { status: 'success', message } })
      this.append(`\n[HotSwap] ${message}\n`)
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e)
      this.set({ reload: { status: 'failed', message } })
      this.append(`\n[HotSwap] ${message}\n`)
    }
  }

  control(cmd: JavaControl): void {
    applyJavaDebugControl(cmd, {
      kind: this.req.launch.kind,
      state: this.state,
      config: this.config,
      reload: (compile) => void this.reload(compile),
      stop: () => this.stop(),
      write: (line) => this.write(line)
    })
  }

  private write(line: string): void {
    if (!this.done && this.host?.stdin.writable) {
      this.host.stdin.write(`${line}\n`)
    }
  }

  start(): Promise<void> {
    return this.run().catch((e) => this.finish('failed', e))
  }

  private async run(): Promise<void> {
    const { req, root } = this
    const { launch } = req
    if (launch.kind === 'junit' || launch.kind === 'attach') {
      if (!req.debug && launch.kind === 'junit') {
        await this.tests()
        return
      }
      const jdk = await projectJdk(req.config.javaHome)
      if (!jdk || !req.debug) {
        throw new Error('请确认 JDK 和调试模式')
      }
      this.set({ status: 'starting' })
      await this.debug(jdk, (port) => {
        void this.tests(port).catch((e) => this.finish('failed', e))
      })
      return
    }
    const { jar, clean, jdk, spawn } = await buildJavaApplication(
      root,
      req,
      this.tasks,
      (output) => this.set({ output }),
      () => this.done
    )
    if (this.done) {
      await clean()
      return
    }
    this.clean = clean
    this.set({ status: 'starting' })
    const startApp = (port?: number): void => {
      if (this.done || this.app) {
        return
      }
      this.append(`\n▶ ${path.basename(jar)}\n`)
      const child = spawn(jar, port)
      this.app = child
      child.stdin.end()
      for (const stream of [child.stdout, child.stderr]) {
        stream.setEncoding('utf8')
        stream.on('data', (chunk: string) => this.append(chunk))
      }
      child.once('error', (e) => void this.finish('failed', e))
      child.once(
        'close',
        (code) =>
          void this.finish(
            code === 0 ? 'stopped' : 'failed',
            code === 0 ? undefined : `JVM 退出码 ${code}，请检查启动参数和模块输出`
          )
      )
      if (!port) {
        this.set({ status: 'running' })
      }
    }
    if (!req.debug) {
      startApp()
      return
    }
    await this.hot.initialize()
    await this.debug(jdk, startApp)
  }

  private async tests(port?: number): Promise<void> {
    if (this.done) {
      return
    }
    const { build, tests, coverage, coverageNotice, coverageDetail } = await runJUnit(
      this.root,
      this.req,
      this.tasks,
      (build) => this.set({ output: build.output }),
      port
    )
    this.set({
      output: build.output,
      results: tests,
      ...(coverage ? { coverage } : {}),
      ...(coverageNotice ? { coverageNotice } : {}),
      ...(coverageDetail ? { coverageDetail } : {})
    })
    const failed = tests.some((test) => test.state === 'failed')
    if (build.status !== 'success' || !tests.length || failed) {
      throw new Error(
        tests.length ? '测试未全部通过' : '没有本次测试报告，请检查测试名、编译输出及 Surefire 配置'
      )
    }
    await this.finish('stopped')
  }

  private async debug(
    jdk: { major: number; executable: string },
    start: (port: number) => void
  ): Promise<void> {
    const program = await helperJdk(jdk)
    if (this.done) {
      return
    }
    this.host = startHost(program, this.helper, this.req.launch, {
      start,
      set: (patch) => this.set(patch),
      append: (text) => this.append(text),
      fail: (e) => void this.finish('failed', e),
      rpc: this.rpc,
      sources: this.sources,
      close: () => {
        if (this.req.launch.kind === 'junit' && this.state.status !== 'starting') {
          return
        }
        if (this.req.launch.kind === 'attach' && this.state.status !== 'starting') {
          this.stop()
          return
        }
        if (!this.done) {
          setTimeout(() => void this.finish('failed', '调试助手已退出'), 500)
        }
      }
    })
    for (const line of this.config.lines()) {
      this.write(line)
    }
  }
}
