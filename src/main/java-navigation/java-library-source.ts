import type {
  JavaLibrarySource,
  JavaNavigationQueryRequest
} from '../../shared/java-navigation/java-navigation-contract'
import { parseJavaNavigationRange } from './java-navigation-locations'
import type { JdtlsProcess } from './jdtls-lsp-client'

export function libraryFile(uri: unknown): { name: string; origin: string } | undefined {
  if (typeof uri !== 'string' || !uri.startsWith('jdt://contents/') || uri.length > 16384) {
    return
  }
  try {
    const segments = decodeURIComponent(new URL(uri).pathname).split('/').filter(Boolean)
    const file = segments.pop()
    if (file && /\.(?:class|java)$/.test(file)) {
      return { name: file.replace(/(?:\$.*)?\.class$/, '.java'), origin: segments.join(' / ') }
    }
  } catch {}
  return undefined
}

export function invokedMethod(request: JavaNavigationQueryRequest): string | undefined {
  const { line, character } = request.position
  const source = request.documentText.split(/\r\n?|\n/)[line]
  if (!source) {
    return
  }
  for (const match of source.matchAll(/[\p{ID_Start}_$][\p{ID_Continue}$]*(?=\s*\()/gu)) {
    if (character >= match.index && character <= match.index + match[0].length) {
      return match[0]
    }
  }
  return undefined
}

// Only resolve class handles issued by this project's language server.
export async function librarySource(
  client: JdtlsProcess,
  raw: unknown,
  requestId: string,
  methodHint?: string
): Promise<JavaLibrarySource | undefined> {
  if (!Array.isArray(raw)) {
    return
  }
  for (const location of raw) {
    const uri = location?.targetUri ?? location?.uri
    const file = libraryFile(uri)
    if (!file) {
      continue
    }
    const { name, origin } = file
    const range = parseJavaNavigationRange(
      location.targetSelectionRange ??
        location.selectionRange ??
        location.targetRange ??
        location.range
    )
    const text = await client.request(
      'java/classFileContents',
      { uri },
      { timeoutMs: 12000, requestId }
    )
    if (typeof text !== 'string' || !text.trim() || text.length > 2 * 1024 * 1024) {
      continue
    }
    const generated = /decompiled|recreated from a \.class|fernflower|class file stub/i.test(
      text.slice(0, 700)
    )
    const declaration = text
      .slice(0, 50000)
      .split('\n')
      .findIndex(
        (line) =>
          line.includes(` ${name.slice(0, -5)}`) && /\b(class|interface|record|enum)\b/.test(line)
      )
    const line = range?.start.line || Math.max(0, declaration)
    const column = range?.start.character ?? 0
    const exact = methodHint && text.split('\n')[line]?.startsWith(methodHint, column)
    return {
      text,
      name,
      origin,
      methodHint: exact ? undefined : methodHint,
      generated,
      line: line + 1,
      column: column + 1
    }
  }
  return undefined
}
