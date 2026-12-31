import { fileURLToPath } from 'node:url'
import { readFile, stat, realpath } from 'node:fs/promises'
import path from 'node:path'
import type {
  JavaEditorRequest,
  JavaEditorResult,
  JavaTextEdit,
  JavaFix
} from '../../shared/java-navigation/java-tools'
import type { JavaNavigationSession } from './java-navigation-session'
import { isStrictlyInsideCanonicalRoot, comparableLocalPath } from './java-navigation-workspace'

type WorkspaceEdit = {
  changes?: Record<string, JavaTextEdit[]>
  documentChanges?: { textDocument?: { uri: string }; edits: JavaTextEdit[] }[]
}
type Action = {
  title: string
  edit?: WorkspaceEdit
  command?: string | { command?: string; arguments?: WorkspaceEdit[] }
  arguments?: WorkspaceEdit[]
}
function editFor(a: Action) {
  if (a.edit) {
    return a.edit
  }
  const command = typeof a.command === 'string' ? a : a.command
  return command?.command === 'java.apply.workspaceEdit' ? command.arguments?.[0] : undefined
}
export async function refactor(
  session: JavaNavigationSession,
  req: JavaEditorRequest,
  uri: string,
  key: string
): Promise<JavaEditorResult> {
  const client = session.activeClient()
  if (!client) {
    return {}
  }
  const { operation, position } = req
  const textDocument = { uri }
  const options = { requestId: req.requestId, timeoutMs: 20000 }
  const docs = session.documentsMap()
  let actions: Action[] = []
  if (operation === 'rename') {
    if (
      !req.newName ||
      req.newName.length > 256 ||
      !/^[\p{L}_$][\p{L}\p{N}_$]*$/u.test(req.newName)
    ) {
      throw new Error('请输入有效的 Java 标识符')
    }
    const edit = (await client.request(
      'textDocument/rename',
      { textDocument, position, newName: req.newName },
      options
    )) as WorkspaceEdit | null
    if (edit) {
      actions = [{ title: req.newName, edit }]
    }
  } else if (operation === 'format') {
    const edits = (await client.request(
      'textDocument/formatting',
      { textDocument, options: { tabSize: 4, insertSpaces: true } },
      options
    )) as JavaTextEdit[]
    if (edits?.length) {
      actions = [{ title: req.relativePath, edit: { changes: { [uri]: edits } } }]
    }
  } else if (operation === 'quickfix' || operation === 'imports') {
    const issues =
      operation === 'imports'
        ? []
        : ((await session.reports.wait(key, docs.get(uri)?.version ?? req.documentVersion))
            .diagnostics ?? [])
    const diagnostics = issues.filter(
      (d) => d.range.start.line <= position.line && d.range.end.line >= position.line
    )
    const range = diagnostics.find(
      (d) =>
        d.range.start.character <= position.character && d.range.end.character >= position.character
    )?.range ??
      diagnostics[0]?.range ?? { start: position, end: position }
    const reply = await client.request(
      'textDocument/codeAction',
      {
        textDocument,
        range,
        context: {
          diagnostics,
          only: [operation === 'imports' ? 'source.organizeImports' : 'quickfix']
        }
      },
      options
    )
    if (Array.isArray(reply)) {
      actions = reply.slice(0, 24)
    }
  }
  const fixes: JavaFix[] = []
  let remaining = 12 * 1024 * 1024
  for (const action of actions) {
    const edit = editFor(action)
    if (!edit) {
      continue
    }
    const files: JavaFix['files'] = []
    const changes =
      edit.documentChanges ??
      Object.entries(edit.changes ?? {}).map(([uri, edits]) => ({ textDocument: { uri }, edits }))
    if (changes.length > 100) {
      throw new Error('一次最多预览 100 个 Java 文件')
    }
    for (const { textDocument: doc, edits } of changes) {
      if (!doc?.uri.startsWith('file:') || !doc.uri.endsWith('.java')) {
        if (operation === 'quickfix') {
          files.length = 0
          break
        }
        throw new Error('不支持移动、创建或重命名文件')
      }
      if (!edits.length) {
        continue
      }
      const filePath = await realpath(fileURLToPath(doc.uri)).catch(() => null)
      if (!filePath) {
        if (operation === 'quickfix') {
          files.length = 0
          break
        }
        throw new Error('文件已变化，请重新预览')
      }
      if (
        !filePath.endsWith('.java') ||
        !isStrictlyInsideCanonicalRoot(req.projectRoot, filePath)
      ) {
        if (operation === 'quickfix') {
          files.length = 0
          break
        }
        throw new Error('修改超出工作区')
      }
      if ((await stat(filePath)).size > remaining) {
        throw new Error('预览超出大小限制')
      }
      const before =
        comparableLocalPath(filePath) === key
          ? req.documentText
          : (docs.get(doc.uri)?.text ?? (await readFile(filePath, 'utf8')))
      remaining -= Buffer.byteLength(before) + Buffer.byteLength(JSON.stringify(edits))
      if (remaining < 0) {
        throw new Error('预览超出大小限制')
      }
      files.push({
        filePath,
        relativePath: path.relative(req.projectRoot, filePath),
        before,
        edits
      })
    }
    if (files.length) {
      fixes.push({ title: action.title, files })
    }
  }
  return { fixes }
}
