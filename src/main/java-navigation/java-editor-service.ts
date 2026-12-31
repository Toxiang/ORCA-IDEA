import path from 'node:path'
import { refactor } from './java-refactor'
import { fileURLToPath, pathToFileURL } from 'node:url'
import type {
  JavaDiagnostic,
  JavaEditorResult,
  JavaEditorRequest,
  JavaProposal
} from '../../shared/java-navigation/java-tools'
import { syncJavaNavigationDocument } from './java-navigation-document-sync'
import type { JavaNavigationSession } from './java-navigation-session'
import { comparableLocalPath } from './java-navigation-workspace'

type Report = { version?: number; diagnostics: JavaDiagnostic[] }

export class JavaReports {
  private reports = new Map<string, Report>()
  private pending = new Map<string, (report?: Report) => void>()

  receive(params: unknown): void {
    const data = params as Report & { uri: string }
    if (!data?.uri?.startsWith('file:') || !Array.isArray(data.diagnostics)) {
      return
    }
    let key: string
    try {
      key = comparableLocalPath(fileURLToPath(data.uri))
    } catch {
      return
    }
    const report = {
      version: data.version,
      diagnostics: data.diagnostics
        .slice(0, 500)
        .map(({ range, message, severity, code, source }) => ({
          range,
          message,
          severity,
          code,
          source
        }))
    }
    if (this.reports.size >= 128) {
      this.reports.delete(this.reports.keys().next().value ?? '')
    }
    this.reports.set(key, report)
    this.pending.get(key)?.(report)
  }

  importProblem(root: string): string | undefined {
    for (const [file, report] of this.reports) {
      if (path.basename(file) !== 'pom.xml') {
        continue
      }
      const relative = path.relative(root, file)
      if (relative.startsWith('..') || path.isAbsolute(relative)) {
        continue
      }
      const error = report.diagnostics.find((d) => d.severity === 1)
      if (!error) {
        continue
      }
      const plugin = /\bmaven-[\w-]+-plugin(?::(?:jar:)?[\w.-]+)?/.exec(error.message)?.[0]
      return plugin ? `${relative} 导入失败，请检查 ${plugin}` : `${relative} 存在 Maven 导入错误`
    }
    return undefined
  }

  invalidate(key: string): void {
    this.reports.delete(key)
    this.pending.get(key)?.()
  }

  reset(): void {
    for (const finish of this.pending.values()) {
      finish()
    }
    this.reports.clear()
  }

  wait(key: string, version: number): Promise<JavaEditorResult> {
    this.pending.get(key)?.()
    const current = this.reports.get(key)
    const matches = (report: Report): boolean =>
      report.version == null || report.version === version
    if (current && matches(current)) {
      return Promise.resolve({ diagnostics: current.diagnostics })
    }
    return new Promise((resolve) => {
      const timer = setTimeout(() => finish(), 10000)
      const finish = (report?: Report): void => {
        if (report && !matches(report)) {
          return
        }
        clearTimeout(timer)
        this.pending.delete(key)
        resolve(report ? { diagnostics: report.diagnostics } : {})
      }
      this.pending.set(key, finish)
    })
  }
}

export async function requestJavaEdit(
  session: JavaNavigationSession,
  req: JavaEditorRequest
): Promise<JavaEditorResult> {
  const uri = pathToFileURL(req.filePath).toString()
  const key = comparableLocalPath(req.filePath)
  const docs = session.documentsMap()
  if (req.operation === 'close') {
    if (docs.delete(uri)) {
      session.activeClient()?.notify('textDocument/didClose', { textDocument: { uri } })
    }
    session.reports.invalidate(key)
    return {}
  }
  await session.ensure()
  const status = await session.waitForSettled(req.operation === 'completion' ? 4000 : 90000)
  const client = session.activeClient()
  if (
    !client ||
    session.isClosed() ||
    status.state !== 'ready' ||
    session.consumeCancelled(req.requestId)
  ) {
    return {}
  }
  if (docs.get(uri)?.text !== req.documentText) {
    session.reports.invalidate(key)
  }
  syncJavaNavigationDocument(client, docs, req)
  if (req.operation === 'diagnostics') {
    return session.reports.wait(key, docs.get(uri)?.version ?? req.documentVersion)
  }
  if (req.operation !== 'completion') {
    return refactor(session, req, uri, key)
  }
  const reply = await client.request(
    'textDocument/completion',
    { textDocument: { uri }, position: req.position, context: { triggerKind: 1 } },
    { requestId: req.requestId, timeoutMs: 6000 }
  )
  const items = Array.isArray(reply) ? reply : (reply as { items?: JavaProposal[] } | null)?.items
  return { items: Array.isArray(items) ? items.slice(0, 250) : [] }
}
