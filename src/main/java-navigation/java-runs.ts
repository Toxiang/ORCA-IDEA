import { SpringHttp } from './spring-http'
import type { SpringRequest } from '../../shared/java-navigation/java-tools'
import path from 'node:path'
import type {
  JavaLaunch,
  JavaControl,
  JavaCoverageCheckRequest,
  JavaCoverageCheckResult,
  JavaRunSession,
  JavaDebugQuery,
  JavaDebugModifyRequest,
  JavaDebugModifyResult,
  JavaVariablePage
} from '../../shared/java-navigation/java-run'
import { checkJavaCoverage } from './java-coverage'
import {
  resolveJavaNavigationAccess,
  type JavaNavigationAccessDeps
} from './java-navigation-access'
import { parseSessionArgs, parseRequestId } from './java-navigation-request'
import { comparableLocalPath } from './java-navigation-workspace'
import {
  isLocalJavaNavigationRemovalHost,
  type JavaNavigationWorkspaceRemovedEvent
} from './java-navigation-workspace-lifecycle'
import { SpringBootSession } from './spring-boot-session'
import type { MavenTasks } from './maven-tasks'

export class JavaRuns {
  private http = new SpringHttp()
  async spring(req: SpringRequest) {
    return this.http.run(await this.root(req), req)
  }
  private sessions = new Map<string, SpringBootSession>()
  constructor(
    private deps: JavaNavigationAccessDeps,
    private tasks: MavenTasks,
    private appPath: string
  ) {}

  private async root(
    req:
      | JavaLaunch
      | JavaControl
      | JavaCoverageCheckRequest
      | JavaDebugQuery
      | JavaDebugModifyRequest
      | SpringRequest
  ): Promise<string> {
    parseRequestId({ requestId: req.id })
    const access = await resolveJavaNavigationAccess(parseSessionArgs(req), this.deps)
    if (!access.usable) {
      throw new Error('请先授权本地 Java 工程')
    }
    return access.canonicalRoot
  }
  private key(root: string, id: string): string {
    return JSON.stringify([comparableLocalPath(root), id])
  }
  async start(req: JavaLaunch, notify: (s: JavaRunSession) => void): Promise<() => void> {
    const root = await this.root(req)
    const key = this.key(root, req.id)
    if (
      !req.profile ||
      typeof req.profile !== 'string' ||
      this.sessions.has(key) ||
      [...this.sessions.values()].some(
        (s) =>
          s.req.profile === req.profile && comparableLocalPath(s.root) === comparableLocalPath(root)
      )
    ) {
      throw new Error('此启动配置已有运行中的服务')
    }
    const helper = path.join(
      this.appPath.replace(/\.asar$/, '.asar.unpacked'),
      'resources',
      'java-run',
      'OrcaDebugger.java'
    )
    const session = new SpringBootSession(root, req, this.tasks, helper, notify, () =>
      this.sessions.delete(key)
    )
    this.sessions.set(key, session)
    void session.start()
    return () => session.stop()
  }

  async query(req: JavaDebugQuery): Promise<JavaVariablePage> {
    const session = this.sessions.get(this.key(await this.root(req), req.id))
    if (!session || session.req.id !== req.id || session.req.worktreeId !== req.worktreeId) {
      throw new Error('调试会话已失效')
    }
    return session.query(req)
  }
  async modify(req: JavaDebugModifyRequest): Promise<JavaDebugModifyResult> {
    const session = this.sessions.get(this.key(await this.root(req), req.id))
    if (!session || session.req.id !== req.id || session.req.worktreeId !== req.worktreeId) {
      throw new Error('调试会话已失效')
    }
    return session.modify(req)
  }
  async control(req: JavaControl): Promise<void> {
    const session = this.sessions.get(this.key(await this.root(req), req.id))
    if (session && session.req.id === req.id && session.req.worktreeId === req.worktreeId) {
      session.control(req)
    }
  }
  async coverageCheck(req: JavaCoverageCheckRequest): Promise<JavaCoverageCheckResult> {
    return checkJavaCoverage(await this.root(req), req.files)
  }
  revoke(root: string): void {
    for (const session of this.sessions.values()) {
      if (comparableLocalPath(session.root) === comparableLocalPath(root)) {
        session.stop()
      }
    }
  }
  remove(event: JavaNavigationWorkspaceRemovedEvent): void {
    if (!isLocalJavaNavigationRemovalHost(event.hostId)) {
      return
    }
    for (const s of this.sessions.values()) {
      const root = comparableLocalPath(s.root)
      if (
        event.worktreeIds?.includes(s.req.worktreeId) ||
        event.paths?.some((p) => comparableLocalPath(p) === root) ||
        (event.repoRemoved && event.repoId && s.req.worktreeId.startsWith(`${event.repoId}::`))
      ) {
        s.stop()
      }
    }
  }
  dispose(): void {
    this.http.stop()
    for (const session of this.sessions.values()) {
      session.stop()
    }
  }
}
