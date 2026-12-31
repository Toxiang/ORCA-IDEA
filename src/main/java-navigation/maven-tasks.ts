import { withIdeaMavenConfig } from './idea-maven-config'
import { stripVTControlCharacters } from 'node:util'
import { decodeWindowsShellOutput } from '../windows/windows-shell-output-decoding'
import path from 'node:path'
import { stat } from 'node:fs/promises'
import { spawnProcess } from '@orca/process-host'
import type { MavenRun } from '../../shared/java-navigation/java-tools'
import type { MavenBuild, MavenProblem } from '../../shared/java-navigation/java-workspace'
import { checkedPom, projectJdk, resolveMaven } from './maven-environment'
import { terminateProcessTree } from './jdtls-process-tree'
import { mavenTestReports } from './maven-test-reports'
import { comparableLocalPath, isStrictlyInsideCanonicalRoot } from './java-navigation-workspace'
import {
  isLocalJavaNavigationRemovalHost,
  type JavaNavigationWorkspaceRemovedEvent
} from './java-navigation-workspace-lifecycle'

function collectProblems(
  output: string,
  root: string,
  cwd: string,
  problems: Map<string, MavenProblem>
): void {
  for (const line of output.split('\n')) {
    const m = /^(?:\[ERROR\]|\[[^\]]+\] ERROR \S+ -)\s+(.+?\.java):\[(\d+),\s*(\d+)\]\s*(.*)/i.exec(
      line
    )
    if (!m) {
      continue
    }
    const filePath = path.resolve(
      cwd,
      process.platform === 'win32' ? m[1].replace(/^\/(?=[a-z]:)/i, '') : m[1]
    )
    if (!isStrictlyInsideCanonicalRoot(root, filePath)) {
      continue
    }
    problems.set(`${filePath}:${m[2]}:${m[3]}`, {
      filePath,
      line: Number(m[2]),
      column: Number(m[3]),
      message: m[4].trim()
    })
    if (problems.size >= 200) {
      break
    }
  }
}

async function prepare(root: string, req: MavenRun, debugPort?: number, classpathFile?: string) {
  const config = await withIdeaMavenConfig(root, req.config)
  const pom = await checkedPom(root, req.pom)
  const reactor = req.alsoMake ? await checkedPom(root, req.reactor) : pom
  const cwd = path.dirname(reactor)
  const program = await resolveMaven(root, cwd, config)
  const jdk = await projectJdk(config.javaHome)
  if (!program) {
    throw new Error('找不到 Maven 或 Wrapper')
  }
  if (!jdk) {
    throw new Error('请配置可用的项目 JDK')
  }
  const goals = req.goals.trim().split(/\s+/)
  if (
    !goals.length ||
    req.goals.length > 2048 ||
    goals.some(
      (s) =>
        !/^[-\p{L}\p{N}_.:,/@+=*#]+$/u.test(s.replaceAll('${project.artifactId}', 'artifactId'))
    )
  ) {
    throw new Error('请输入 Maven 目标和参数，例如 clean package -DskipTests')
  }
  const args = ['-B', '-Dstyle.color=never', '-f', path.basename(reactor)]
  if (config.settingsFile) {
    if (!path.isAbsolute(config.settingsFile) || !(await stat(config.settingsFile)).isFile()) {
      throw new Error('请检查 settings.xml 路径')
    }
    args.push('-s', config.settingsFile)
  }
  if (config.localRepository) {
    if (!path.isAbsolute(config.localRepository)) {
      throw new Error('本地仓库必须是绝对路径')
    }
    args.push(`-Dmaven.repo.local=${config.localRepository}`)
  }
  if (config.offline) {
    args.push('-o')
  }
  if (config.skipTests) {
    args.push('-DskipTests')
  }
  if (config.updateSnapshots) {
    args.push('-U')
  }
  if (config.profiles.length) {
    args.push('-P', config.profiles.join(','))
  }
  if (pom !== reactor) {
    args.push('-pl', path.relative(cwd, path.dirname(pom)).split(path.sep).join('/'), '-am')
  }
  if (debugPort) {
    args.push(
      `-Dmaven.surefire.debug=-agentlib:jdwp=transport=dt_socket,server=n,suspend=y,address=127.0.0.1:${debugPort}`,
      '-DforkCount=1',
      '-DreuseForks=true'
    )
  }
  if (classpathFile) {
    args.push(`-Dmdep.outputFile=${classpathFile}`)
  }
  args.push(...goals)
  if (
    process.platform === 'win32' &&
    [program, ...args].some((value) => /[%&|<>^"\r\n]/.test(value))
  ) {
    throw new Error('路径或参数含 Windows 批处理特殊字符')
  }
  const env = {
    ...process.env,
    JAVA_HOME: jdk.home,
    ...(process.platform === 'win32'
      ? {
          MAVEN_OPTS: [
            process.env.MAVEN_OPTS,
            '-Dsun.stdout.encoding=UTF-8 -Dsun.stderr.encoding=UTF-8'
          ]
            .filter(Boolean)
            .join(' ')
        }
      : {}),
    PATH: [path.join(jdk.home, 'bin'), process.env.PATH].join(path.delimiter)
  }
  return { program, args, cwd, env }
}

type Task = { finished: Promise<void>; id: string; worktreeId: string; cancel: () => void }

export class MavenTasks {
  private tasks = new Map<string, Task>()

  async runForSession(
    root: string,
    req: MavenRun,
    notify: (build: MavenBuild) => void,
    stopped: () => boolean,
    classpathFile?: string
  ): Promise<MavenBuild> {
    const key = comparableLocalPath(root)
    let current = this.tasks.get(key)
    while (current) {
      await current.finished
      if (stopped()) {
        throw new Error('已取消构建')
      }
      current = this.tasks.get(key)
    }
    return this.run(root, req, notify, undefined, classpathFile)
  }

  async run(
    root: string,
    req: MavenRun,
    notify: (build: MavenBuild) => void,
    debugPort?: number,
    classpathFile?: string
  ): Promise<MavenBuild> {
    const key = comparableLocalPath(root)
    if (this.tasks.has(key)) {
      throw new Error('该项目正在构建')
    }
    let cancelled = false
    let release!: () => void
    const task: Task = {
      finished: new Promise<void>((resolve) => {
        release = resolve
      }),
      id: req.id,
      worktreeId: req.worktreeId,
      cancel: () => {
        cancelled = true
      }
    }
    this.tasks.set(key, task)
    try {
      const { program, args, cwd, env } = await prepare(root, req, debugPort, classpathFile)
      const build: MavenBuild = {
        id: req.id,
        status: 'running',
        command: [program, ...args].join(' '),
        output: '',
        problems: [],
        startedAt: Date.now()
      }
      if (cancelled) {
        return { ...build, status: 'cancelled', endedAt: Date.now() }
      }
      notify(build)
      const child = spawnProcess({
        program,
        args,
        cwd,
        env,
        stdio: 'pipe',
        detached: process.platform !== 'win32',
        timeoutMs: null
      })
      task.cancel = () => {
        cancelled = true
        void terminateProcessTree(child)
      }
      child.stdin.end()
      let timer: NodeJS.Timeout | undefined
      const problems = new Map<string, MavenProblem>()
      const append = (chunk: string): void => {
        const clean = stripVTControlCharacters(chunk)
        if (problems.size < 200 && clean.includes('ERROR')) {
          collectProblems(clean, root, cwd, problems)
        }
        build.output = (build.output + clean).slice(-256 * 1024)
        timer ??= setTimeout(() => {
          timer = undefined
          notify(build)
        }, 150)
      }
      for (const stream of [child.stdout, child.stderr]) {
        let pending = Buffer.alloc(0)
        stream.on('data', (chunk: Buffer) => {
          const bytes = pending.length ? Buffer.concat([pending, chunk]) : chunk
          const end = bytes.length > 65536 ? bytes.length : bytes.lastIndexOf(10) + 1
          if (end) {
            append(decodeWindowsShellOutput(bytes.subarray(0, end)))
          }
          pending = Buffer.from(bytes.subarray(end))
        })
        stream.on('end', () => {
          if (pending.length) {
            append(decodeWindowsShellOutput(pending))
          }
        })
      }
      const code = await new Promise<number>((resolve) => {
        child.once('error', (e) => {
          append(e.message)
          resolve(-1)
        })
        child.once('close', (code) => resolve(code ?? -1))
      })
      clearTimeout(timer)
      const tests = cancelled
        ? undefined
        : await mavenTestReports(root, req.modulePoms, build.startedAt).catch(() => undefined)
      return {
        ...build,
        exitCode: code,
        endedAt: Date.now(),
        status: cancelled ? 'cancelled' : code === 0 ? 'success' : 'failed',
        problems: [...problems.values()],
        tests
      }
    } finally {
      this.tasks.delete(key)
      release()
    }
  }

  cancel(root: string, id?: string): void {
    const task = this.tasks.get(comparableLocalPath(root))
    if (task && (id === undefined || task.id === id)) {
      task.cancel()
    }
  }

  remove(event: JavaNavigationWorkspaceRemovedEvent): void {
    if (!isLocalJavaNavigationRemovalHost(event.hostId)) {
      return
    }
    for (const [root, task] of this.tasks) {
      if (
        event.worktreeIds?.includes(task.worktreeId) ||
        event.paths?.some((p) => comparableLocalPath(p) === root) ||
        (event.repoRemoved && event.repoId && task.worktreeId.startsWith(`${event.repoId}::`))
      ) {
        task.cancel()
      }
    }
  }

  dispose(): void {
    for (const task of this.tasks.values()) {
      task.cancel()
    }
  }
}
