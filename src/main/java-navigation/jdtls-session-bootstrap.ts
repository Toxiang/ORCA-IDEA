import type { JdtlsProcess } from './jdtls-lsp-client'
import { buildInitializeParams } from './jdtls-settings'
import { projectSamples, verifyProjectIndex } from './jdtls-project-index'

const SERVICE_READY_TIMEOUT_MS = 180000

export class JdtlsReadyGate {
  private ready = false
  private waiter: { resolve: () => void; timer: NodeJS.Timeout } | null = null

  markReady(): void {
    this.ready = true
    this.releaseWaiter()
  }

  wait(timeoutMs: number): Promise<void> {
    if (this.ready) {
      return Promise.resolve()
    }
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.waiter = null
        reject(new Error('Java language server startup timed out'))
      }, timeoutMs)
      this.waiter = { resolve, timer }
    })
  }

  reset(): void {
    this.ready = false
    this.releaseWaiter()
  }

  cancel(): void {
    this.releaseWaiter()
  }

  private releaseWaiter(): void {
    const waiter = this.waiter
    this.waiter = null
    if (waiter) {
      clearTimeout(waiter.timer)
      waiter.resolve()
    }
  }
}

export async function bootstrapJdtlsSession(params: {
  client: JdtlsProcess
  projectRoot: string
  settings: Record<string, unknown>
  readyGate: JdtlsReadyGate
  isCanceled: () => boolean
  importProblem: () => string | undefined
  setStatus: (state: 'importing' | 'ready', reason: string, detail?: string) => void
}): Promise<void> {
  const { client, projectRoot, settings, readyGate, isCanceled, setStatus } = params
  const samples = await projectSamples(projectRoot, isCanceled)
  if (isCanceled()) {
    return
  }
  await client.request(
    'initialize',
    buildInitializeParams(
      projectRoot,
      settings,
      samples.map((s) => s.uri)
    ),
    {
      timeoutMs: 60000
    }
  )
  if (isCanceled()) {
    return
  }
  client.notify('initialized', {})
  client.notify('workspace/didChangeConfiguration', { settings })
  setStatus('importing', 'starting-server')
  await readyGate.wait(SERVICE_READY_TIMEOUT_MS)
  if (isCanceled()) {
    return
  }
  setStatus('importing', 'importing-project')
  const result = await verifyProjectIndex(client, samples, isCanceled, params.importProblem)
  if (isCanceled()) {
    return
  }
  setStatus('ready', result.reason, result.detail)
}
