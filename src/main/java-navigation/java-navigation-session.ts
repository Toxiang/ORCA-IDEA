import { mavenImportSettings, type JavaIndexSettings } from './jdtls-maven'
import { mkdir, stat } from 'node:fs/promises'
import path from 'node:path'
import type {
  JavaNavigationQueryRequest,
  JavaNavigationQueryResult,
  JavaNavigationStatus
} from '../../shared/java-navigation/java-navigation-contract'
import {
  resolveBundledJava21Runtime,
  resolveJdtlsInstallation,
  resolveJdkInstallation,
  type JdtlsInstallation,
  type JdkInstallation
} from './jdtls-environment'
import { JdtlsProcess } from './jdtls-lsp-client'
import { resolveLombokAgent } from './jdtls-launch'
import { JavaReports } from './java-editor-service'
import { projectJdk as inspectJdk } from './maven-environment'
import { buildJdtlsSettings } from './jdtls-settings'
import { JavaNavigationStatusTracker } from './java-navigation-status-tracker'
import { runJavaNavigationQuery } from './java-navigation-query'
import { JdtlsReadyGate, bootstrapJdtlsSession } from './jdtls-session-bootstrap'

export type JavaNavigationSessionOptions = {
  worktreeId: string
  projectRoot: string
  hostId: string
  dataDir: string
  appPath: string
  userData: string
  isPackaged: boolean
  resourcesPath?: string
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

export class JavaNavigationSession {
  private readonly tracker: JavaNavigationStatusTracker
  private readonly readyGate = new JdtlsReadyGate()
  readonly reports = new JavaReports()
  editorSettings?: JavaIndexSettings
  private client: JdtlsProcess | null = null
  private ensurePromise: Promise<JavaNavigationStatus> | null = null
  private disposed = false
  private jdtls: JdtlsInstallation | null = null
  private jdk: JdkInstallation | null = null
  private cleanup?: () => Promise<void>
  private settings: Record<string, unknown> = {}
  private documents = new Map<string, { version: number; text: string }>()
  private cancelledRequests = new Set<string>()
  private permanentFailure: string | null = null

  constructor(private readonly options: JavaNavigationSessionOptions) {
    this.tracker = new JavaNavigationStatusTracker(options.projectRoot)
  }

  private setStatus(
    state: JavaNavigationStatus['state'],
    extra: Partial<JavaNavigationStatus> = {}
  ): JavaNavigationStatus {
    return this.tracker.set({
      state,
      projectRoot: this.options.projectRoot,
      ...(this.jdtls ? { serviceVersion: this.jdtls.serviceVersion } : {}),
      ...(this.jdk ? { javaHome: this.jdk.home, javaVersion: this.jdk.version } : {}),
      ...extra
    })
  }

  statusSnapshot(): JavaNavigationStatus {
    return this.tracker.snapshot()
  }

  ensure(): Promise<JavaNavigationStatus> {
    if (this.disposed) {
      return Promise.resolve(this.statusSnapshot())
    }
    if (this.ensurePromise) {
      return this.ensurePromise
    }
    if (this.client || this.permanentFailure) {
      return Promise.resolve(this.statusSnapshot())
    }
    const pending = this.startEnsure().finally(() => {
      if (this.ensurePromise === pending) {
        this.ensurePromise = null
      }
    })
    this.ensurePromise = pending
    return pending
  }

  private async startEnsure(): Promise<JavaNavigationStatus> {
    if (!(await stat(this.options.projectRoot).catch(() => null))?.isDirectory()) {
      this.permanentFailure = 'invalid-project-root'
      return this.setStatus('unavailable', { reason: 'invalid-project-root' })
    }
    if (this.options.hostId !== 'local') {
      this.permanentFailure = 'unsupported-host'
      return this.setStatus('unavailable', { reason: 'unsupported-host' })
    }
    const jdtls = await resolveJdtlsInstallation(this.options)
    if (this.disposed) {
      return this.statusSnapshot()
    }
    if (!jdtls) {
      this.permanentFailure = 'jdtls-not-found'
      return this.setStatus('unavailable', { reason: 'jdtls-not-found' })
    }
    const jdk = this.options.isPackaged
      ? await resolveBundledJava21Runtime(this.options)
      : await resolveJdkInstallation(21, {
          envVariables: ['ORCA_JDTLS_JAVA_HOME', 'ORCA_JAVA_HOME_21'],
          allowNewer: true
        })
    if (this.disposed) {
      return this.statusSnapshot()
    }
    if (!jdk) {
      this.permanentFailure = 'java-21-not-found'
      return this.setStatus('unavailable', { reason: 'java-21-not-found' })
    }
    const projectJdk = this.editorSettings?.javaHome
      ? await inspectJdk(this.editorSettings.javaHome)
      : await resolveJdkInstallation(17, {
          envVariables: ['ORCA_JAVA17_HOME'],
          allowNewer: false
        })
    if (this.disposed) {
      return this.statusSnapshot()
    }
    this.jdtls = jdtls
    this.jdk = jdk
    const lombokJar = await resolveLombokAgent(this.options)
    try {
      await mkdir(this.options.dataDir, { recursive: true })
      const settings = await mavenImportSettings(this.options.dataDir, this.editorSettings)
      this.cleanup = settings?.cleanup
      if (this.disposed) {
        await this.cleanup?.()
      }
      this.settings = buildJdtlsSettings(jdk, projectJdk, settings)
    } catch (error) {
      this.permanentFailure = 'data-dir-failed'
      return this.setStatus('unavailable', {
        reason: 'data-dir-failed',
        detail: error instanceof Error ? error.message : undefined
      })
    }
    if (this.disposed) {
      return this.statusSnapshot()
    }
    this.setStatus('starting', { reason: 'spawning' })
    try {
      const client = new JdtlsProcess({
        javaExecutable: jdk.executable,
        javaHome: jdk.home,
        launcherJar: jdtls.launcherJar,
        lombokJar,
        configDir: jdtls.configDir,
        dataDir: this.options.dataDir,
        projectRoot: this.options.projectRoot,
        workspaceName: path.basename(this.options.projectRoot),
        settings: this.settings,
        onNotification: (method, params) => this.handleNotification(method, params),
        onExit: (detail) => {
          if (this.client === client) {
            this.handleClientExit(detail)
          }
        }
      })
      this.client = client
      client.start()
      void this.bootstrap(client).catch((error: unknown) => {
        if (this.disposed || this.client !== client) {
          return
        }
        client.kill()
        void this.cleanup?.()
        this.client = null
        this.setStatus('unavailable', {
          reason: 'initialize-failed',
          detail: error instanceof Error ? error.message : 'initialize failed'
        })
      })
    } catch (error) {
      this.client = null
      void this.cleanup?.()
      this.permanentFailure = 'spawn-failed'
      return this.setStatus('unavailable', {
        reason: 'spawn-failed',
        detail: error instanceof Error ? error.message : undefined
      })
    }
    return this.statusSnapshot()
  }

  hasStarted(): boolean {
    return Boolean(this.client || this.ensurePromise || this.permanentFailure)
  }

  private idleReset(): void {
    this.readyGate.reset()
    this.documents.clear()
    this.reports.reset()
    this.cancelledRequests.clear()
  }

  private async bootstrap(client: JdtlsProcess): Promise<void> {
    await bootstrapJdtlsSession({
      client,
      projectRoot: this.options.projectRoot,
      settings: this.settings,
      readyGate: this.readyGate,
      isCanceled: () => this.disposed || this.client !== client,
      importProblem: () => this.reports.importProblem(this.options.projectRoot),
      setStatus: (state, reason, detail) => this.setStatus(state, { reason, detail })
    })
  }

  private handleNotification(method: string, params: unknown): void {
    if (method === 'textDocument/publishDiagnostics') {
      this.reports.receive(params)
    }
    if (method !== 'language/status' || !isRecord(params)) {
      return
    }
    const combined = `${typeof params.type === 'string' ? params.type : ''} ${typeof params.message === 'string' ? params.message : ''}`
    if (/ServiceReady/i.test(combined)) {
      this.readyGate.markReady()
    }
  }

  private handleClientExit(detail: string): void {
    if (this.disposed) {
      return
    }
    this.client = null
    void this.cleanup?.()
    this.idleReset()
    this.setStatus('unavailable', { reason: 'server-exited', detail })
  }

  waitForSettled(timeoutMs: number, requestId?: string): Promise<JavaNavigationStatus> {
    if (requestId && this.cancelledRequests.has(requestId)) {
      return Promise.resolve(this.statusSnapshot())
    }
    return this.tracker.waitForSettled(timeoutMs, requestId)
  }

  isClosed(): boolean {
    return this.disposed
  }

  activeClient(): JdtlsProcess | null {
    return this.client
  }

  documentsMap(): Map<string, { version: number; text: string }> {
    return this.documents
  }

  consumeCancelled(requestId: string): boolean {
    return this.cancelledRequests.delete(requestId)
  }

  cancel(requestId: string): void {
    this.cancelledRequests.add(requestId)
    this.tracker.cancel(requestId)
    if (this.cancelledRequests.size > 128) {
      const first = this.cancelledRequests.values().next().value
      if (first) {
        this.cancelledRequests.delete(first)
      }
    }
    this.client?.cancel(requestId)
  }

  abortPending(): void {
    this.client?.rejectAllPending(new Error('Java navigation session stopped'))
  }

  query(request: JavaNavigationQueryRequest): Promise<JavaNavigationQueryResult> {
    return runJavaNavigationQuery(this, request)
  }

  async stop(): Promise<JavaNavigationStatus> {
    this.disposed = true
    const client = this.client
    this.client = null
    this.readyGate.cancel()
    const stopped = this.setStatus('idle', { reason: 'stopped' })
    this.idleReset()
    if (client) {
      client.rejectAllPending(new Error('Java navigation session stopped'))
      await client.shutdown()
    }
    await this.cleanup?.()
    return stopped
  }

  dispose(): void {
    if (this.disposed) {
      return
    }
    this.disposed = true
    this.readyGate.cancel()
    this.client?.kill()
    void this.cleanup?.()
    this.client = null
  }
}
