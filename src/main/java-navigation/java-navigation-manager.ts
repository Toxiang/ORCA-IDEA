import { withIdeaMavenConfig } from './idea-maven-config'
import { indexSettings } from './jdtls-maven'
import type {
  JavaCallHierarchyExpandResult,
  JavaCallHierarchyPrepareResult,
  JavaNavigationQueryRequest,
  JavaNavigationQueryResult,
  JavaNavigationStatus
} from '../../shared/java-navigation/java-navigation-contract'
import {
  buildAuthorizedQuery,
  resolveCanonicalDirectory,
  resolveJavaNavigationAccess,
  withAuthorization,
  type JavaNavigationAccess,
  type JavaNavigationAccessDeps
} from './java-navigation-access'
import { JavaNavigationAuthorizationStore } from './java-navigation-authorization-store'
import {
  parseAuthorizationRequest,
  parseQueryRequest,
  parseRequestId,
  parseSessionArgs
} from './java-navigation-request'
import { JavaCallHierarchyManager } from './java-call-hierarchy-manager'
import {
  JavaNavigationSessionPool,
  type JavaNavigationSessionEntry
} from './java-navigation-session-pool'
import type { JavaNavigationWorkspaceCatalog } from './java-navigation-workspace'
import type { JavaNavigationWorkspaceRemovedEvent } from './java-navigation-workspace-lifecycle'
import { applyJavaNavigationWorkspaceRemoval } from './java-navigation-workspace-removal'

import { MavenTasks } from './maven-tasks'
import { JavaRuns } from './java-runs'
import { inspectMaven } from './maven-environment'
import { requestJavaEdit } from './java-editor-service'
import type {
  JavaEditorRequest,
  JavaEditorResult,
  MavenOptions,
  MavenInspection,
  MavenRun
} from '../../shared/java-navigation/java-tools'
import type { MavenBuild } from '../../shared/java-navigation/java-workspace'

export type JavaNavigationManagerOptions = {
  appPath: string
  userData: string
  isPackaged: boolean
  resourcesPath?: string
  workspaces: JavaNavigationWorkspaceCatalog
}

export class JavaNavigationManager {
  private readonly authorizations: JavaNavigationAuthorizationStore
  private readonly deps: JavaNavigationAccessDeps
  private readonly pool: JavaNavigationSessionPool
  private readonly callHierarchy: JavaCallHierarchyManager
  private readonly builds = new MavenTasks()
  readonly runs: JavaRuns

  constructor(options: JavaNavigationManagerOptions) {
    this.authorizations = new JavaNavigationAuthorizationStore(options.userData)
    this.deps = { authorizations: this.authorizations, workspaces: options.workspaces }
    this.runs = new JavaRuns(this.deps, this.builds, options.appPath)
    this.pool = new JavaNavigationSessionPool(options)
    this.callHierarchy = new JavaCallHierarchyManager(this.deps, this.pool)
  }

  private idleAuthorizedStatus(canonicalRoot: string): JavaNavigationStatus {
    return {
      state: 'idle',
      reason: 'authorized',
      projectRoot: canonicalRoot,
      authorized: true
    }
  }

  async handleWorkspaceRemoved(event: JavaNavigationWorkspaceRemovedEvent): Promise<void> {
    this.runs.remove(event)
    this.builds.remove(event)
    await applyJavaNavigationWorkspaceRemoval(event, {
      authorizations: this.authorizations,
      pool: this.pool,
      workspaces: this.deps.workspaces
    })
  }

  async ensure(raw: unknown): Promise<JavaNavigationStatus> {
    const parsed = parseSessionArgs(raw)
    const access = await resolveJavaNavigationAccess(parsed, this.deps)
    if (!access.usable) {
      if (access.canonicalRoot) {
        await this.pool.stopRoot(access.canonicalRoot)
      }
      return access.status
    }
    const entry = this.pool.acquire(access, true)
    return entry
      ? withAuthorization(await entry.session.ensure(), true)
      : this.idleAuthorizedStatus(access.canonicalRoot)
  }

  async status(raw: unknown): Promise<JavaNavigationStatus> {
    const parsed = parseSessionArgs(raw)
    const access = await resolveJavaNavigationAccess(parsed, this.deps)
    if (!access.usable) {
      if (access.canonicalRoot) {
        await this.pool.stopRoot(access.canonicalRoot)
      }
      return access.status
    }
    const entry = this.pool.acquire(access, false)
    return entry
      ? withAuthorization(entry.session.statusSnapshot(), true)
      : this.idleAuthorizedStatus(access.canonicalRoot)
  }

  private async finalizeQueryResult(
    access: JavaNavigationAccess & { usable: true },
    entry: JavaNavigationSessionEntry,
    raw: JavaNavigationQueryResult
  ): Promise<JavaNavigationQueryResult> {
    const fresh = await resolveJavaNavigationAccess(access.parsed, this.deps)
    if (fresh.usable && this.pool.isCurrent(entry)) {
      return { ...raw, status: withAuthorization(raw.status, true) }
    }
    const status = fresh.usable
      ? {
          state: 'idle' as const,
          reason: 'stopped',
          projectRoot: fresh.canonicalRoot,
          authorized: true
        }
      : fresh.status
    return { status, locations: [], cancelled: true }
  }

  async query(raw: unknown): Promise<JavaNavigationQueryResult> {
    const draft = parseQueryRequest(raw)
    const access = await resolveJavaNavigationAccess(draft.session, this.deps)
    if (!access.usable) {
      if (access.canonicalRoot) {
        await this.pool.stopRoot(access.canonicalRoot)
      }
      return { status: access.status, locations: [] }
    }
    const built = await buildAuthorizedQuery(draft, access)
    if ('status' in built) {
      return { status: built.status, locations: [] }
    }
    const entry = this.pool.acquire(access, true)
    if (!entry) {
      return { status: this.idleAuthorizedStatus(access.canonicalRoot), locations: [] }
    }
    const request: JavaNavigationQueryRequest = built.request
    this.pool.addPending(request.requestId, entry)
    let result: JavaNavigationQueryResult
    try {
      await entry.session.ensure()
      result = await entry.session.query(request)
    } catch (error) {
      result = {
        status: entry.session.statusSnapshot(),
        locations: [],
        error: error instanceof Error ? error.message : 'Java navigation failed'
      }
    } finally {
      this.pool.removePending(request.requestId, entry)
    }
    return this.finalizeQueryResult(access, entry, result)
  }

  cancel(raw: unknown): void {
    const requestId = parseRequestId(raw)
    this.pool.cancel(requestId)
  }

  async stop(raw: unknown): Promise<JavaNavigationStatus> {
    const parsed = parseSessionArgs(raw)
    const resolved = await resolveCanonicalDirectory(parsed, this.deps, {
      requireTrustedWorkspace: false
    })
    if ('access' in resolved) {
      return resolved.access.status
    }
    const { canonicalRoot } = resolved
    await this.pool.stopRoot(canonicalRoot)
    return {
      state: 'idle',
      reason: 'stopped',
      projectRoot: canonicalRoot,
      authorized: await this.authorizations.isAuthorized(canonicalRoot)
    }
  }

  async setAuthorization(raw: unknown): Promise<JavaNavigationStatus> {
    const parsed = parseAuthorizationRequest(raw)
    const resolved = await resolveCanonicalDirectory(parsed.session, this.deps, {
      requireTrustedWorkspace: parsed.authorized
    })
    if ('access' in resolved) {
      return resolved.access.status
    }
    const { canonicalRoot } = resolved
    if (!parsed.authorized) {
      this.runs.revoke(canonicalRoot)
      this.builds.cancel(canonicalRoot)
      const stopping = this.pool.stopRoot(canonicalRoot)
      await this.authorizations.setAuthorized(canonicalRoot, false)
      await stopping
      return {
        state: 'disabled',
        reason: 'revoked',
        projectRoot: canonicalRoot,
        authorized: false
      }
    }
    await this.authorizations.setAuthorized(canonicalRoot, true)
    const access: JavaNavigationAccess & { usable: true } = {
      usable: true,
      parsed: parsed.session,
      canonicalRoot,
      authorized: true
    }
    const entry = this.pool.acquire(access, false)
    return entry
      ? withAuthorization(entry.session.statusSnapshot(), true)
      : this.idleAuthorizedStatus(canonicalRoot)
  }

  prepareCallHierarchy(raw: unknown): Promise<JavaCallHierarchyPrepareResult> {
    return this.callHierarchy.prepare(raw)
  }

  expandCallHierarchy(raw: unknown): Promise<JavaCallHierarchyExpandResult> {
    return this.callHierarchy.expand(raw)
  }

  async inspect(args: MavenOptions): Promise<MavenInspection> {
    const access = await resolveJavaNavigationAccess(parseSessionArgs(args), this.deps)
    if (!access.canonicalRoot || (!access.usable && access.status.reason !== 'not-authorized')) {
      throw new Error('请使用本地工作区')
    }
    const config = access.usable
      ? await withIdeaMavenConfig(access.canonicalRoot, args.config)
      : args.config
    const model = await inspectMaven(access.canonicalRoot, config, args.previewOnly)
    if (access.usable && !args.previewOnly) {
      const settings = await indexSettings(model, config)
      let entry = this.pool.acquire(access, true)
      if (
        entry &&
        (args.refreshIndex ||
          JSON.stringify(entry.session.editorSettings) !== JSON.stringify(settings))
      ) {
        if (entry.session.hasStarted()) {
          await this.pool.stopRoot(access.canonicalRoot)
          entry = this.pool.acquire(access, true)
        }
        if (entry) {
          entry.session.editorSettings = settings
        }
      }
    }
    return model
  }

  async build(args: MavenRun, notify: (build: MavenBuild) => void): Promise<MavenBuild> {
    const access = await resolveJavaNavigationAccess(parseSessionArgs(args), this.deps)
    if (!access.usable) {
      throw new Error('请先授权本地 Java 工程')
    }
    return this.builds.run(access.canonicalRoot, args, notify)
  }

  async cancelBuild(args: unknown): Promise<void> {
    const access = await resolveJavaNavigationAccess(parseSessionArgs(args), this.deps)
    if (access.usable) {
      const id = parseRequestId({ requestId: (args as { id: string }).id })
      this.builds.cancel(access.canonicalRoot, id)
    }
  }

  async edit(args: JavaEditorRequest): Promise<JavaEditorResult> {
    const draft = parseQueryRequest(args)
    const access = await resolveJavaNavigationAccess(draft.session, this.deps)
    if (!access.usable) {
      return {}
    }
    const built = await buildAuthorizedQuery(draft, access)
    if ('status' in built) {
      return {}
    }
    const entry = this.pool.acquire(access, args.operation !== 'close')
    if (!entry) {
      return {}
    }
    this.pool.addPending(draft.requestId, entry)
    try {
      const reply = await requestJavaEdit(entry.session, {
        ...built.request,
        projectRoot: access.canonicalRoot,
        operation: args.operation,
        newName: args.newName
      })
      return this.pool.isCurrent(entry) ? reply : {}
    } finally {
      this.pool.removePending(draft.requestId, entry)
    }
  }

  disposeAll(): void {
    this.runs.dispose()
    this.builds.dispose()
    this.pool.disposeAll()
  }
}
